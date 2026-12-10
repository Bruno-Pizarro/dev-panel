import { useState } from 'react';
import { cn } from '../../lib/cn';
import { stepBody, type Material } from '../../lib/toys/physics';
import { useFrame } from '../../lib/toys/hooks';
import { ToyPanel } from './ToyPanel';
import { useBall, worldSize } from './useBall';

interface Kind { id: string; label: string; radius: number; material: Material; background: string; heavy?: boolean }

const KINDS: Kind[] = [
  { id: 'tennis', label: 'Tenis', radius: 22, background: 'radial-gradient(circle at 35% 30%, #f4ff8a, #a8c618 70%)', material: { gravity: 2200, bounce: 0.74, airDrag: 0.08, floorFriction: 1.2 } },
  { id: 'beach', label: 'Playa', radius: 48, background: 'conic-gradient(#ef4444 0 60deg, #fff 0 120deg, #3b82f6 0 180deg, #fff 0 240deg, #facc15 0 300deg, #fff 0)', material: { gravity: 550, bounce: 0.7, airDrag: 0.9, floorFriction: 0.8 } },
  { id: 'bowling', label: 'Bowling', radius: 34, background: 'radial-gradient(circle at 35% 30%, #6366f1, #111827 65%)', heavy: true, material: { gravity: 3200, bounce: 0.22, airDrag: 0.02, floorFriction: 0.4 } },
  { id: 'super', label: 'Superball', radius: 16, background: 'radial-gradient(circle at 35% 30%, #f9a8d4, #db2777 70%)', material: { gravity: 2000, bounce: 0.96, airDrag: 0.01, floorFriction: 0.2 } },
];
const SIZES = [{ label: 'Chica', factor: 0.7 }, { label: 'Normal', factor: 1 }, { label: 'Grande', factor: 1.7 }];

/** La bowling sacude un poco el panel al caer fuerte (no si el sistema pide menos movimiento). */
const shake = () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.getElementById('root')?.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(4px)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(0)' }], { duration: 160 });
};

const Ball = ({ kind, factor }: { kind: Kind; factor: number }) => {
  const radius = kind.radius * factor;
  const ball = useBall({ x: window.innerWidth - 200, y: 120, vx: -260, vy: 0, r: radius });
  useFrame((seconds) => {
    ball.body.current = { ...ball.body.current, r: radius };
    if (!ball.held.current) {
      const next = stepBody(ball.body.current, kind.material, worldSize(), seconds);
      ball.body.current = next.body;
      if (kind.heavy && next.impact > 700) shake();
    }
    ball.draw(seconds);
  });
  return <button ref={ball.node} type="button" {...ball.handlers} aria-label={`Pelota de ${kind.label}`} className="pointer-events-auto fixed left-0 top-0 z-40 cursor-grab touch-none rounded-full shadow-lg active:cursor-grabbing" style={{ width: radius * 2, height: radius * 2, background: kind.background }} />;
};

export const BallToy = ({ onClose }: { onClose: () => void }) => {
  const [kind, setKind] = useState<Kind>(KINDS[0]!);
  const [factor, setFactor] = useState(1);
  const option = (active: boolean) => cn('rounded-md border px-2 py-1', active ? 'border-accent text-accent' : 'border-line text-muted hover:text-fg');
  return (
    <>
      <Ball kind={kind} factor={factor} />
      <ToyPanel title="Pelota" onClose={onClose}>
        <div className="flex flex-wrap gap-1.5">{KINDS.map((item) => <button key={item.id} type="button" className={option(item.id === kind.id)} onClick={() => setKind(item)}>{item.label}</button>)}</div>
        <div className="mt-2 flex flex-wrap gap-1.5">{SIZES.map((size) => <button key={size.label} type="button" className={option(size.factor === factor)} onClick={() => setFactor(size.factor)}>{size.label}</button>)}</div>
        <p className="mt-2 text-muted">Agarrala y soltala con impulso.</p>
      </ToyPanel>
    </>
  );
};
