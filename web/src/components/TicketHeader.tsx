import { ExternalLink, GitBranch, TriangleAlert } from 'lucide-react';
import type { TicketDetail } from '../lib/types';
import { Badge, toneOf } from './Badge';
import { DiscordThreadLink } from './DiscordThreadLink';

export const TicketHeader = ({ detail }: { detail: TicketDetail }) => (
  <header className="mb-6">
    <div className="flex flex-wrap items-center gap-3">
      <span className="font-mono text-accent">{detail.ticket ? `#${detail.ticket}` : detail.dir}</span>
      {detail.estado && <Badge tone={toneOf(detail.estado)}>{detail.estado}</Badge>}
      {detail.meta?.url && (
        <a href={detail.meta.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm text-muted hover:text-accent">
          Abrir ticket <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
      <DiscordThreadLink ticket={detail.ticket ?? null} />
    </div>
    <h1 className="mt-1 text-2xl font-semibold tracking-tight">{detail.title}</h1>
    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-muted">
      {detail.rama && <span className="inline-flex items-center gap-1.5 font-mono text-sm"><GitBranch className="size-4" aria-hidden />{detail.rama}</span>}
      {detail.repos.length > 0 && <span className="text-sm">Repos: {detail.repos.join(', ')}</span>}
      {detail.meta?.responsable && <span className="text-sm">Responsable: {detail.meta.responsable}</span>}
    </div>
    {detail.metaIssues && (
      <div role="alert" className="mt-3 rounded-lg border border-warning bg-surface-2 px-3 py-2 text-sm">
        <p className="inline-flex items-center gap-1.5 font-medium text-warning">
          <TriangleAlert className="size-4" aria-hidden />
          {detail.hasMeta ? <span><span className="font-mono">ticket.json</span> tiene campos con error: se ignoran y el resto se muestra.</span> : <span>No se pudo leer <span className="font-mono">ticket.json</span>.</span>}
        </p>
        <ul className="mt-1 list-disc pl-5 text-muted">{detail.metaIssues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
      </div>
    )}
    {!detail.hasMeta && !detail.metaIssues && <p className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-muted">Esta carpeta no tiene <span className="font-mono">ticket.json</span>: se muestran solo sus archivos. Las skills lo generan al cerrar cada etapa.</p>}
  </header>
);
