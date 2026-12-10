import { useEffect, useRef } from 'react';
import { throwVelocity, type Body, type Sample, type World } from '../../lib/toys/physics';

export const worldSize = (): World => ({ width: window.innerWidth, height: window.innerHeight - 32 });

/**
 * Una pelota que se dibuja moviendo el nodo directamente (sin renderizar React en cada cuadro) y que se puede agarrar y lanzar.
 */
export const useBall = (initial: Body, onRelease?: () => void) => {
  const node = useRef<HTMLButtonElement>(null);
  const body = useRef<Body>(initial);
  const held = useRef(false);
  const samples = useRef<Sample[]>([]);
  const spin = useRef(0);
  // Si el juguete se guarda mientras se arrastra, la selección de texto vuelve igual.
  useEffect(() => () => { document.body.style.userSelect = ''; }, []);

  const draw = (seconds = 0) => {
    const { x, y, r, vx } = body.current;
    spin.current += (vx / r) * seconds * (180 / Math.PI);
    if (node.current) node.current.style.transform = `translate(${x - r}px, ${y - r}px) rotate(${spin.current}deg)`;
  };

  const handlers = {
    onPointerDown: (event: React.PointerEvent) => {
      // Sin esto, arrastrar selecciona el texto del panel que hay debajo.
      event.preventDefault();
      document.body.style.userSelect = 'none';
      window.getSelection()?.removeAllRanges();
      held.current = true;
      samples.current = [{ x: event.clientX, y: event.clientY, t: event.timeStamp }];
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (!held.current) return;
      samples.current = [...samples.current.slice(-12), { x: event.clientX, y: event.clientY, t: event.timeStamp }];
      body.current = { ...body.current, x: event.clientX, y: event.clientY, vx: 0, vy: 0 };
      draw();
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (!held.current) return;
      held.current = false;
      document.body.style.userSelect = '';
      samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
      body.current = { ...body.current, ...throwVelocity(samples.current) };
      onRelease?.();
    },
  };

  return { node, body, held, draw, handlers };
};
