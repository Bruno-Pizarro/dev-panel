import { useRef, useState } from 'react';
import { bounceOffPoint, stepBody, wentIn, type Hoop } from '../../lib/toys/physics';
import { useFrame, useToyBest } from '../../lib/toys/hooks';
import { ToyPanel } from './ToyPanel';
import { useBall, worldSize } from './useBall';

const MATERIAL = { gravity: 1900, bounce: 0.35, airDrag: 0.35, floorFriction: 6 };
const RADIUS = 18;
const HOOP_WIDTH = 90;
const HOOP_HEIGHT = 100;

const startPoint = () => ({ x: window.innerWidth * 0.2, y: window.innerHeight - 32 - RADIUS, vx: 0, vy: 0, r: RADIUS });
const hoopNow = (): Hoop => ({ x: window.innerWidth * 0.62, y: window.innerHeight - 32 - HOOP_HEIGHT, width: HOOP_WIDTH });
/** Casi siempre sin viento; a veces sopla el ventilador. */
const nextWind = (): number => (Math.random() < 0.6 ? 0 : Math.round((Math.random() - 0.5) * 12) * 100);

export const BasketToy = ({ onClose }: { onClose: () => void }) => {
  const [streak, setStreak] = useState(0);
  const [wind, setWind] = useState(0);
  const [message, setMessage] = useState('Arrastrá el bollo y soltalo hacia el cesto.');
  const [best, saveBest] = useToyBest('basket');
  const thrown = useRef(false);
  const settled = useRef(0);
  const ball = useBall(startPoint(), () => { thrown.current = true; });
  const hoop = hoopNow();

  const finish = (scored: boolean) => {
    thrown.current = false;
    settled.current = 0;
    const value = scored ? streak + 1 : 0;
    setStreak(value);
    saveBest(value);
    setMessage(scored ? '¡Adentro!' : 'Afuera. Otra vez.');
    setWind(nextWind());
    ball.body.current = startPoint();
  };

  useFrame((seconds) => {
    if (thrown.current && !ball.held.current) {
      const target = hoopNow();
      const before = ball.body.current;
      const { body } = stepBody(before, MATERIAL, worldSize(), seconds, wind);
      const next = bounceOffPoint(bounceOffPoint(body, target.x, target.y, 0.4), target.x + target.width, target.y, 0.4);
      ball.body.current = next;
      if (wentIn(before, next, target)) finish(true);
      else if (next.y >= worldSize().height - RADIUS - 1) {
        settled.current += seconds;
        if (settled.current > 0.6) finish(false);
      }
    }
    ball.draw(seconds);
  });

  return (
    <>
      <div className="pointer-events-none fixed z-30 rounded-b-xl border-x-4 border-b-4 border-muted bg-surface-2/70" style={{ left: hoop.x, top: hoop.y, width: HOOP_WIDTH, height: HOOP_HEIGHT }} aria-hidden />
      <button ref={ball.node} type="button" {...ball.handlers} aria-label="Bollo de papel" className="pointer-events-auto fixed left-0 top-0 z-40 cursor-grab touch-none rounded-[45%_55%_50%_50%] border border-gray-400 bg-gray-100 shadow active:cursor-grabbing" style={{ width: RADIUS * 2, height: RADIUS * 2 }} />
      <ToyPanel title="Papelito al cesto" onClose={onClose}>
        <p className="text-3xl font-bold tabular-nums">{streak}</p>
        <p className="text-muted">Récord: {best}. {message}</p>
        {wind !== 0 && <p className="mt-1 text-warning">Ventilador {wind > 0 ? '→' : '←'} fuerza {Math.abs(wind) / 100}</p>}
      </ToyPanel>
    </>
  );
};
