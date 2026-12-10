import { useEffect, useRef } from 'react';
import { useGame, gameStore } from '../rewards/gameStore';

/** Llama a `onFrame` en cada cuadro con los segundos transcurridos (acotados: al volver a la pestaña no salta). */
export const useFrame = (onFrame: (seconds: number) => void): void => {
  const callback = useRef(onFrame);
  callback.current = onFrame;
  useEffect(() => {
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      callback.current(Math.min(1 / 30, Math.max(0, (now - last) / 1000)));
      last = now;
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, []);
};

/** Récord de un juguete, guardado con el resto de lo divertido (se ve igual desde cualquier navegador). */
export const useToyBest = (toy: string): [number, (value: number) => void] => {
  const { state } = useGame();
  const key = `toyBest:${toy}`;
  const best = Number(state.flags[key] ?? 0);
  const save = (value: number) =>
    gameStore.updateState((current) => (value > Number(current.flags[key] ?? 0) ? { ...current, flags: { ...current.flags, [key]: value } } : current));
  return [best, save];
};
