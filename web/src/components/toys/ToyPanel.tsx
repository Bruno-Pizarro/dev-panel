import { X } from 'lucide-react';
import type { ReactNode } from 'react';

/** Cartelito del juguete activo, abajo a la derecha y por encima de la barra de actividad. */
export const ToyPanel = ({ title, onClose, children }: { title: string; onClose: () => void; children?: ReactNode }) => (
  <div className="pointer-events-auto fixed right-4 z-50 w-72 rounded-xl border border-line bg-surface p-3 text-sm shadow-xl" style={{ bottom: 'calc(var(--footer-h, 0px) + 0.75rem)' }} role="dialog" aria-label={title}>
    <div className="mb-2 flex items-center justify-between gap-2">
      <span className="font-semibold">{title}</span>
      <button type="button" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Guardar el juguete" title="Guardar (Esc)"><X className="size-4" aria-hidden /></button>
    </div>
    {children}
  </div>
);
