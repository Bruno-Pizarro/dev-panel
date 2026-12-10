/** Lógica de la nave destructora (pura, sin DOM): unidades en px y segundos. */
export interface Rect { left: number; top: number; width: number; height: number }
export interface Ship { x: number; y: number; vx: number; vy: number }

const THRUST = 2600;
const DAMPING = 3.2;

/** Mueve la nave con las teclas apretadas (`dx`/`dy` entre -1 y 1), con algo de inercia, sin salirse de la pantalla. */
export const moveShip = (ship: Ship, dx: number, dy: number, width: number, height: number, dt: number): Ship => {
  const drag = Math.max(0, 1 - DAMPING * dt);
  let vx = (ship.vx + dx * THRUST * dt) * drag;
  let vy = (ship.vy + dy * THRUST * dt) * drag;
  let x = ship.x + vx * dt;
  let y = ship.y + vy * dt;
  if (x < 16 || x > width - 16) { x = Math.min(width - 16, Math.max(16, x)); vx = 0; }
  if (y < 16 || y > height - 16) { y = Math.min(height - 16, Math.max(16, y)); vy = 0; }
  return { x, y, vx, vy };
};

export interface Layer { rect: Rect; depth: number; covered: number }

/**
 * Qué recibe el tiro: solo lo que ya no tiene nada encima (`covered` = 0), así primero cae el texto, después el botón y al final el
 * fondo. Entre varios gana el de más arriba (más profundo) y, a igual altura, el más chico.
 */
export const pickTarget = <T extends Layer>(targets: T[], x: number, y: number): T | null => {
  let best: T | null = null;
  for (const target of targets) {
    const { left, top, width, height } = target.rect;
    if (target.covered > 0 || x < left || x > left + width || y < top || y > top + height) continue;
    if (!best || target.depth > best.depth || (target.depth === best.depth && width * height < best.rect.width * best.rect.height)) best = target;
  }
  return best;
};

/** Cuántos tiros aguanta: lo chico cae de uno, las cajas grandes aguantan más. */
export const hitPoints = (rect: Rect): number => Math.min(10, 1 + Math.floor((rect.width * rect.height) / 18_000));
