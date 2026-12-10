import { ToyBrick } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { BallToy } from './BallToy';
import { BasketToy } from './BasketToy';
import { CradleToy } from './CradleToy';
import { JuggleToy } from './JuggleToy';
import { ShipToy } from './ShipToy';

const TOYS: { id: string; label: string; emoji: string; Toy: ComponentType<{ onClose: () => void }> }[] = [
  { id: 'ball', label: 'Pelota', emoji: '🎾', Toy: BallToy },
  { id: 'basket', label: 'Papelito al cesto', emoji: '🗑️', Toy: BasketToy },
  { id: 'juggle', label: 'Jueguitos', emoji: '⚽', Toy: JuggleToy },
  { id: 'cradle', label: 'Péndulo', emoji: '⚪', Toy: CradleToy },
  { id: 'ship', label: 'Nave destructora', emoji: '🚀', Toy: ShipToy },
];

/**
 * Caja de juguetes de la barra de actividad: para entretener las manos mientras trabaja un agente. Solo el juguete captura el mouse
 * (el panel se sigue usando), `Esc` lo guarda y si un agente termina mientras jugás, avisa ahí mismo.
 */
export const ToyBox = ({ agentsRunning }: { agentsRunning: number }) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const previous = useRef(agentsRunning);
  const toy = TOYS.find((item) => item.id === active);

  useEffect(() => {
    if (agentsRunning < previous.current && active) setFinished(true);
    previous.current = agentsRunning;
  }, [agentsRunning, active]);

  useEffect(() => {
    if (!open && !active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      setActive(null);
      setFinished(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, active]);

  const close = () => {
    setActive(null);
    setFinished(false);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} title="Juguetes" className="flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-surface-2 hover:text-fg">
        <ToyBrick className="size-4" aria-hidden /><span className="sr-only">Juguetes</span>
      </button>
      {createPortal(
        <>
          {open && (
            <div className="fixed right-4 z-50 w-56 rounded-xl border border-line bg-surface p-1.5 text-sm shadow-xl" style={{ bottom: 'calc(var(--footer-h, 0px) + 0.5rem)' }} role="menu">
              {TOYS.map((item) => (
                <button key={item.id} type="button" role="menuitem" onClick={() => { setActive(item.id); setOpen(false); setFinished(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2">
                  <span aria-hidden>{item.emoji}</span>{item.label}
                </button>
              ))}
            </div>
          )}
          {toy && !open && <toy.Toy key={toy.id} onClose={close} />}
          {finished && (
            <button type="button" onClick={() => setFinished(false)} className="fixed left-1/2 top-16 z-[200] -translate-x-1/2 rounded-full border border-accent bg-surface px-4 py-2 text-sm font-medium text-accent shadow-xl">Terminó un agente de Claude</button>
          )}
        </>,
        document.body,
      )}
    </>
  );
};
