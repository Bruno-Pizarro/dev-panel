import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import type { DevPanelConfig } from '../config.js';

/** `ticket.json`: lo escriben las skills al cerrar cada etapa; todo es opcional para tolerar carpetas viejas. */
export const ticketMetaSchema = z
  .object({
    ticket: z.union([z.string(), z.number()]).transform(String).optional(),
    titulo: z.string().optional(),
    url: z.string().optional(),
    estado: z.string().optional(),
    responsable: z.string().optional(),
    rama: z.string().optional(),
    /** "desarrollo" = lo desarrollo yo; "revision" = solo reviso el desarrollo de otra persona (va solo a Pruebas). */
    tipo: z.enum(['desarrollo', 'revision']).optional(),
    /** Servicios que hay que tener levantados para probar el ticket aunque no se modifiquen (se suman a los de `repos`). */
    servicios: z.array(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/)).optional(),
    repos: z.array(z.string()).optional(),
    /** Casos para probar a mano: texto o `{ caso, esperado?, grupo?, ruta?, url? }` (`ruta`: path del front, ej. `/profile`; `url`: enlace completo). El avance (tildes) vive en el panel. */
    pruebasManuales: z.array(z.union([z.string(), z.object({ caso: z.string(), esperado: z.string().optional(), grupo: z.string().optional(), ruta: z.string().optional(), url: z.string().optional() })])).optional(),
    /** Orden en que se mergean los MRs (nombres de repo). Por defecto: los backends en orden alfabético y el front al final. */
    ordenMerge: z.array(z.string()).optional(),
    /** Notas sobre los datos de prueba del ticket. Solo se muestran: el panel nunca ejecuta lo que dicen. */
    datosPrueba: z.object({ descripcion: z.string().optional(), siembra: z.string().optional(), limpieza: z.string().optional(), avisos: z.array(z.string()).optional() }).optional(),
    mrs: z.array(z.object({ fecha: z.string().optional(), repo: z.string().optional(), iid: z.number().optional(), url: z.string().optional(), autor: z.string().optional(), estado: z.string().optional() }).passthrough()).optional(),
    /** Puntos críticos que dejó una revisión (de Claude o a mano): se resaltan en la pestaña Cambios. */
    cambiosCriticos: z.array(z.object({ repo: z.string().optional(), path: z.string(), linea: z.number().int().optional(), lineas: z.union([z.string(), z.number().int()]).optional(), motivo: z.string(), severidad: z.string().optional(), categoria: z.string().optional() }).passthrough()).optional(),
    codeReview: z.array(z.object({ fecha: z.string().optional(), veredicto: z.string().optional(), resumen: z.string().optional(), hallazgos: z.number().optional() }).passthrough()).optional(),
    pruebas: z.array(z.object({ conclusion: z.string().optional(), fecha: z.string().optional(), resumen: z.string().optional(), resultado: z.string().optional(), archivo: z.string().optional(), capturas: z.array(z.string()).optional() }).passthrough()).optional(),
    plan: z.object({ resumen: z.string().optional(), diagrama: z.string().optional(), referenciaVisual: z.string().optional() }).passthrough().optional(),
  })
  .passthrough();
export type TicketMeta = z.infer<typeof ticketMetaSchema>;

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);
const TEXT_EXT = new Set(['.md', '.mmd']);
const HTML_EXT = new Set(['.html', '.htm']);
const MAX_DEPTH = 4;
const MAX_FILES = 600;
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const IGNORED_DIRS = new Set(['node_modules', '.git', 'snapshots']);

export const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
};

export interface TicketFiles {
  docs: string[];
  diagrams: string[];
  images: string[];
}

export interface TicketSummary {
  dir: string;
  ticket: string | null;
  title: string;
  estado: string | null;
  rama: string | null;
  repos: string[];
  mrs: number;
  lastUpdated: number;
  docs: number;
  images: number;
  hasMeta: boolean;
  /** Problemas de `ticket.json`: campos descartados o archivo ilegible. */
  metaIssues?: string[];
  lastTest: { fecha: string | null; resultado: string | null } | null;
  review: string | null;
}

export interface TicketDetail extends TicketSummary {
  meta: TicketMeta | null;
  files: TicketFiles;
}

/** "33526-pendientes-firma" → { ticket: "33526", slug: "pendientes firma" }; otras carpetas no tienen número de ticket. */
export const parseDirName = (dir: string): { ticket: string | null; title: string } => {
  const match = /^(\d{4,6})[-_ ]?(.*)$/.exec(dir);
  const raw = (match ? match[2] : dir) || dir;
  const title = raw.replace(/[-_]+/g, ' ').trim();
  return { ticket: match?.[1] ?? null, title: title ? title[0]!.toUpperCase() + title.slice(1) : dir };
};

const walk = (root: string, dir: string, depth: number, files: string[]): void => {
  if (depth > MAX_DEPTH || files.length >= MAX_FILES) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(root, full, depth + 1, files);
    else if (entry.isFile()) files.push(relative(root, full).split(sep).join('/'));
    if (files.length >= MAX_FILES) return;
  }
};

/** Describe un campo inválido de forma que se pueda corregir a mano: `tipo: se esperaba "desarrollo" o "revision"`. */
const describeIssue = (issue: z.ZodIssue): string => {
  const field = issue.path.join('.');
  if (issue.code === z.ZodIssueCode.invalid_enum_value) return `${field}: se esperaba ${issue.options.map((option) => `"${option}"`).join(' o ')}`;
  if (issue.code === z.ZodIssueCode.invalid_type) return issue.received === 'undefined' ? `${field}: falta` : `${field}: tipo no válido (se esperaba ${issue.expected} y llegó ${issue.received})`;
  return `${field}: valor no válido`;
};

/**
 * Lee `ticket.json` sin perderlo todo por un campo mal escrito: los campos inválidos se descartan y se informan en `issues`
 * (nunca con el valor, por si alguien pegó algo sensible); el resto se usa igual.
 */
const readMeta = (root: string): { meta: TicketMeta | null; issues: string[] } => {
  const file = join(root, 'ticket.json');
  if (!existsSync(file)) return { meta: null, issues: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return { meta: null, issues: ['El archivo no es un JSON válido (revisá comas, comillas y llaves)'] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { meta: null, issues: ['El archivo tiene que ser un objeto JSON'] };
  const parsed = ticketMetaSchema.safeParse(raw);
  if (parsed.success) return { meta: parsed.data, issues: [] };
  const invalid = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
  const rest = ticketMetaSchema.safeParse(Object.fromEntries(Object.entries(raw).filter(([key]) => !invalid.has(key))));
  return { meta: rest.success ? rest.data : null, issues: parsed.error.issues.map(describeIssue) };
};

const classify = (files: string[]): TicketFiles => ({
  docs: files.filter((file) => extname(file).toLowerCase() === '.md').sort(),
  diagrams: files.filter((file) => extname(file).toLowerCase() === '.mmd').sort(),
  images: files.filter((file) => IMAGE_EXT.has(extname(file).toLowerCase())).sort(),
});

const buildDetail = (extraRoot: string, dir: string): TicketDetail => {
  const root = join(extraRoot, dir);
  const all: string[] = [];
  walk(root, root, 0, all);
  const files = classify(all);
  const { meta, issues } = readMeta(root);
  const parsed = parseDirName(dir);
  const mtimes = all.map((file) => statSync(join(root, file)).mtimeMs);
  const lastUpdated = mtimes.length ? Math.max(...mtimes) : statSync(root).mtimeMs;
  const lastTest = meta?.pruebas?.length ? meta.pruebas[meta.pruebas.length - 1]! : null;
  const review = meta?.codeReview?.length ? (meta.codeReview[meta.codeReview.length - 1]!.veredicto ?? null) : null;
  return {
    dir,
    ticket: meta?.ticket ?? parsed.ticket,
    title: meta?.titulo ?? parsed.title,
    estado: meta?.estado ?? null,
    rama: meta?.rama ?? null,
    repos: meta?.repos ?? [],
    mrs: meta?.mrs?.length ?? 0,
    lastUpdated,
    docs: files.docs.length,
    images: files.images.length,
    hasMeta: meta !== null,
    ...(issues.length ? { metaIssues: issues } : {}),
    lastTest: lastTest ? { fecha: lastTest.fecha ?? null, resultado: lastTest.resultado ?? null } : null,
    review,
    meta,
    files,
  };
};

const summarize = ({ meta: _meta, files: _files, ...summary }: TicketDetail): TicketSummary => summary;

/** Carpetas que no son tickets: las configuradas y, si está dentro de la base de conocimiento, la carpeta del Daily. */
export const ignoredDirs = (config: DevPanelConfig): string[] => {
  const daily = resolve(config.paths.daily);
  const insideExtra = resolve(daily, '..') === resolve(config.paths.extra) ? [basename(daily)] : [];
  return [...new Set([...config.paths.ignoreDirs, ...insideExtra])];
};

const ticketDirs = (extraRoot: string, ignore: string[] = []): string[] => {
  if (!existsSync(extraRoot)) return [];
  return readdirSync(extraRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !IGNORED_DIRS.has(entry.name) && !ignore.includes(entry.name) && /^[\w][\w .-]*$/.test(entry.name))
    .map((entry) => entry.name);
};

export const listTickets = (extraRoot: string, ignore: string[] = []): TicketSummary[] =>
  ticketDirs(extraRoot, ignore)
    .map((dir) => summarize(buildDetail(extraRoot, dir)))
    .sort((a, b) => b.lastUpdated - a.lastUpdated);

export const getTicket = (extraRoot: string, dir: string, ignore: string[] = []): TicketDetail | null =>
  ticketDirs(extraRoot, ignore).includes(dir) ? buildDetail(extraRoot, dir) : null;

export type ResolvedFile = { ok: true; absolute: string; ext: string } | { ok: false; status: 400 | 404; error: string };

/**
 * Resuelve un archivo de una carpeta de ticket. Solo md, mmd, html (referencias visuales), imágenes y ticket.json; la ruta real
 * (tras resolver symlinks) debe seguir dentro de la carpeta del ticket.
 */
export const resolveTicketFile = (extraRoot: string, dir: string, path: string, kind: 'text' | 'image' | 'html', ignore: string[] = []): ResolvedFile => {
  if (!ticketDirs(extraRoot, ignore).includes(dir)) return { ok: false, status: 404, error: 'Ticket no encontrado' };
  if (!path || path.includes('\0') || path.startsWith('/') || path.split(/[\\/]/).includes('..')) return { ok: false, status: 400, error: 'Ruta inválida' };
  const ext = extname(path).toLowerCase();
  const allowed = kind === 'image' ? IMAGE_EXT.has(ext) : kind === 'html' ? HTML_EXT.has(ext) : TEXT_EXT.has(ext) || basename(path) === 'ticket.json';
  if (!allowed) return { ok: false, status: 400, error: 'Tipo de archivo no permitido' };
  const root = resolve(extraRoot, dir);
  const candidate = resolve(root, path);
  if (!existsSync(candidate) || !statSync(candidate).isFile()) return { ok: false, status: 404, error: 'Archivo no encontrado' };
  const real = realpathSync(candidate);
  if (!real.startsWith(realpathSync(root) + sep)) return { ok: false, status: 400, error: 'Ruta fuera de la carpeta del ticket' };
  if (kind !== 'image' && statSync(real).size > MAX_TEXT_BYTES) return { ok: false, status: 400, error: 'Archivo demasiado grande' };
  return { ok: true, absolute: real, ext };
};

export class TicketDeleteError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export const TRASH_DIR = '.papelera';

/**
 * "Elimina" una carpeta de ticket moviéndola a `.papelera/` dentro de la base de conocimiento (se puede recuperar a mano).
 * Exige que se escriba el nombre exacto de la carpeta y que sea una carpeta real de la lista (no un enlace hacia afuera).
 */
export const trashTicket = (extraRoot: string, dir: string, typedName: string, ignore: string[] = [], now = new Date()): { movedTo: string } => {
  if (!ticketDirs(extraRoot, ignore).includes(dir)) throw new TicketDeleteError('Ticket no encontrado', 404);
  if (typedName !== dir) throw new TicketDeleteError('El nombre escrito no coincide con el de la carpeta');
  const source = resolve(extraRoot, dir);
  if (realpathSync(source) !== source || !statSync(source).isDirectory()) throw new TicketDeleteError('La carpeta es un enlace o no es una carpeta: no se mueve');
  const trash = join(extraRoot, TRASH_DIR);
  mkdirSync(trash, { recursive: true });
  const target = join(trash, `${dir}__${now.toISOString().replace(/[:.]/g, '-')}`);
  renameSync(source, target);
  return { movedTo: relative(extraRoot, target) };
};

export interface TicketServices {
  /** Opcionales que hay que levantar (los obligatorios se levantan siempre). */
  optional: string[];
  /** Servicios del ticket que siempre están arriba (obligatorios, RabbitMQ, Mongo, MinIO): no hace falta pedirlos. */
  always: string[];
  /** Repos o servicios del ticket que no corresponden a un servicio del compose (ej. el front) o que no están en la configuración. */
  skipped: string[];
  source: 'ticket.json' | 'repos' | 'repos + ticket.json' | 'ninguno';
}

/**
 * Servicios que necesita un ticket para probarse: los de sus `repos` (según `repoServices`) **más** los `servicios` de
 * ticket.json, que sirven para declarar lo que hay que tener levantado aunque no se modifique (por ejemplo `firma`).
 */
export const servicesForTicket = (config: DevPanelConfig, meta: TicketMeta | null): TicketServices => {
  const { optional, mandatory, stage1, stage2 } = config.startup;
  const known = new Set(optional);
  const alwaysUp = new Set([...mandatory, ...stage1, ...stage2]);
  const repos = meta?.repos ?? [];
  const declared = meta?.servicios ?? [];
  const wanted = [...repos.map((repo) => ({ label: repo, service: config.repoServices[repo] ?? repo })), ...declared.map((name) => ({ label: name, service: name }))];
  const source: TicketServices['source'] = repos.length && declared.length ? 'repos + ticket.json' : declared.length ? 'ticket.json' : repos.length ? 'repos' : 'ninguno';
  return {
    optional: [...new Set(wanted.filter((item) => known.has(item.service)).map((item) => item.service))],
    always: [...new Set(wanted.filter((item) => alwaysUp.has(item.service)).map((item) => item.service))],
    skipped: [...new Set(wanted.filter((item) => !known.has(item.service) && !alwaysUp.has(item.service)).map((item) => item.label))],
    source,
  };
};

export const CAPTURES_DIR = 'capturas';
/** Cabeceras con las que se sirve una referencia visual en HTML: documento aislado (origen opaco), sin red, sin formularios y sin acceso al panel. */
export const REFERENCE_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data:; base-uri 'none'; form-action 'none'; sandbox allow-scripts";

export const MAX_CAPTURE_BYTES = 8 * 1024 * 1024;

/** Tipo real de la imagen según sus primeros bytes (no se confía en el nombre ni en lo que diga el navegador). SVG no se acepta: puede llevar scripts. */
export const sniffImage = (bytes: Buffer): '.png' | '.jpg' | '.gif' | '.webp' | null => {
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return '.jpg';
  if (bytes.length > 6 && ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('latin1'))) return '.gif';
  if (bytes.length > 12 && bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return '.webp';
  return null;
};

/**
 * Agrega una captura a la carpeta `capturas/` del ticket. El nombre se limpia (solo letras, números, `.`, `_`, `-`), la extensión sale del contenido
 * real y nunca pisa un archivo existente (agrega `-2`, `-3`…). Devuelve la ruta relativa a la carpeta del ticket.
 */
export const saveCapture = (extraRoot: string, dir: string, rawName: string, bytes: Buffer, ignore: string[] = [], now = new Date()): { path: string } => {
  if (!ticketDirs(extraRoot, ignore).includes(dir)) throw new TicketDeleteError('Ticket no encontrado', 404);
  if (bytes.length === 0) throw new TicketDeleteError('La imagen está vacía');
  if (bytes.length > MAX_CAPTURE_BYTES) throw new TicketDeleteError('La imagen pesa más de 8 MB', 413);
  const ext = sniffImage(bytes);
  if (!ext) throw new TicketDeleteError('Solo se aceptan imágenes PNG, JPG, GIF o WebP');
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
  const base = basename(rawName.replace(/\\/g, '/'), extname(rawName)).replace(/[^\w.-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 60) || `captura-${stamp}`;
  const folder = resolve(extraRoot, dir, CAPTURES_DIR);
  mkdirSync(folder, { recursive: true });
  if (!realpathSync(folder).startsWith(realpathSync(resolve(extraRoot, dir)) + sep)) throw new TicketDeleteError('La carpeta de capturas es un enlace: no se escribe');
  let name = `${base}${ext}`;
  for (let n = 2; existsSync(join(folder, name)); n += 1) name = `${base}-${n}${ext}`;
  writeFileSync(join(folder, name), bytes, { flag: 'wx' });
  return { path: `${CAPTURES_DIR}/${name}` };
};

/** «Elimina» una captura moviéndola a `.papelera/capturas/` (recuperable a mano). Solo imágenes dentro de la carpeta del ticket. */
export const trashCapture = (extraRoot: string, dir: string, path: string, ignore: string[] = [], now = new Date()): { movedTo: string } => {
  const file = resolveTicketFile(extraRoot, dir, path, 'image', ignore);
  if (!file.ok) throw new TicketDeleteError(file.error, file.status);
  const trash = join(extraRoot, TRASH_DIR, 'capturas');
  mkdirSync(trash, { recursive: true });
  const target = join(trash, `${dir}__${now.toISOString().replace(/[:.]/g, '-')}__${basename(path)}`);
  renameSync(file.absolute, target);
  return { movedTo: relative(extraRoot, target) };
};
