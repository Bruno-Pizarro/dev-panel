import { useRef, useState } from 'react';
import { cradleAngles } from '../../lib/toys/physics';
import { useFrame } from '../../lib/toys/hooks';
import { ToyPanel } from './ToyPanel';

const COUNT = 5;
const RADIUS = 18;
const LENGTH = 90;

export const CradleToy = ({ onClose }: { onClose: () => void }) => {
  const [angles, setAngles] = useState<number[]>(() => Array(COUNT).fill(0));
  const motion = useRef<{ pulled: number; side: 'left' | 'right'; time: number } | null>(null);

  useFrame((seconds) => {
    const current = motion.current;
    if (!current) return;
    current.time += seconds;
    setAngles(cradleAngles(COUNT, current.pulled, current.side, current.time));
    if (current.time > 30) {
      motion.current = null;
      setAngles(Array(COUNT).fill(0));
    }
  });

  // Tocar una bolita levanta ella y las que tiene hacia ese lado.
  const release = (index: number) => {
    const side = index < COUNT / 2 ? 'left' : 'right';
    motion.current = { side, pulled: side === 'left' ? index + 1 : COUNT - index, time: 0 };
  };

  return (
    <ToyPanel title="Péndulo de Newton" onClose={onClose}>
      <svg viewBox="0 0 264 150" className="w-full">
        <line x1="40" y1="10" x2="224" y2="10" className="stroke-muted" strokeWidth="4" strokeLinecap="round" />
        {angles.map((angle, index) => (
          <g key={index} transform={`rotate(${angle} ${60 + index * RADIUS * 2} 10)`}>
            <line x1={60 + index * RADIUS * 2} y1="10" x2={60 + index * RADIUS * 2} y2={10 + LENGTH} className="stroke-muted" strokeWidth="1.5" />
            <circle cx={60 + index * RADIUS * 2} cy={10 + LENGTH} r={RADIUS} className="cursor-pointer fill-accent stroke-surface" strokeWidth="1" onPointerDown={() => release(index)} role="button" aria-label={`Soltar bolita ${index + 1}`} />
          </g>
        ))}
      </svg>
      <p className="text-muted">Tocá una bolita: las de las puntas salen de a una, hacia el centro salen de a más.</p>
    </ToyPanel>
  );
};
