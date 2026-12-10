import { useRef, useState } from 'react';
import { kick, stepBody } from '../../lib/toys/physics';
import { useFrame, useToyBest } from '../../lib/toys/hooks';
import { ToyPanel } from './ToyPanel';
import { useBall, worldSize } from './useBall';

const MATERIAL = { gravity: 1500, bounce: 0.55, airDrag: 0.1, floorFriction: 2 };
const RADIUS = 32;

export const JuggleToy = ({ onClose }: { onClose: () => void }) => {
  const [count, setCount] = useState(0);
  const [best, saveBest] = useToyBest('juggle');
  const ball = useBall({ x: window.innerWidth / 2, y: window.innerHeight - 64, vx: 0, vy: 0, r: RADIUS });
  const running = useRef(0);

  useFrame((seconds) => {
    const next = stepBody(ball.body.current, MATERIAL, worldSize(), seconds);
    ball.body.current = next.body;
    // Tocó el piso: se corta la serie.
    if (next.impact > 0 && running.current > 0) {
      running.current = 0;
      setCount(0);
    }
    ball.draw(seconds);
  });

  const touch = (event: React.PointerEvent) => {
    event.preventDefault();
    ball.body.current = kick(ball.body.current, event.clientX);
    running.current += 1;
    setCount(running.current);
    saveBest(running.current);
  };

  return (
    <>
      <button ref={ball.node} type="button" onPointerDown={touch} aria-label="Patear la pelota" className="pointer-events-auto fixed left-0 top-0 z-40 flex touch-none items-center justify-center rounded-full leading-none drop-shadow-lg" style={{ width: RADIUS * 2, height: RADIUS * 2, fontSize: RADIUS * 2 }}>⚽</button>
      <ToyPanel title="Jueguitos" onClose={onClose}>
        <p className="text-3xl font-bold tabular-nums">{count}</p>
        <p className="text-muted">Récord: {best}. Tocá la pelota antes de que caiga.</p>
      </ToyPanel>
    </>
  );
};
