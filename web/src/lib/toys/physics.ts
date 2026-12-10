/** Física mínima de los juguetes (puro, sin DOM): unidades en px y segundos. */
export interface Body { x: number; y: number; vx: number; vy: number; r: number }
export interface World { width: number; height: number }
export interface Material { gravity: number; bounce: number; airDrag: number; floorFriction: number }

const MAX_SPEED = 4200;
const REST_SPEED = 45;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Avanza un paso y rebota contra los bordes. `impact` es la velocidad con la que tocó el piso (0 si no lo tocó). */
export const stepBody = (body: Body, material: Material, world: World, dt: number, wind = 0): { body: Body; impact: number } => {
  let vx = (body.vx + wind * dt) * Math.max(0, 1 - material.airDrag * dt);
  let vy = (body.vy + material.gravity * dt) * Math.max(0, 1 - material.airDrag * dt);
  let x = body.x + vx * dt;
  let y = body.y + vy * dt;
  let impact = 0;
  if (x < body.r) { x = body.r; vx = Math.abs(vx) * material.bounce; }
  if (x > world.width - body.r) { x = world.width - body.r; vx = -Math.abs(vx) * material.bounce; }
  if (y < body.r) { y = body.r; vy = Math.abs(vy) * material.bounce; }
  if (y >= world.height - body.r) {
    y = world.height - body.r;
    if (vy > REST_SPEED) impact = vy;
    vy = -vy * material.bounce;
    if (Math.abs(vy) < REST_SPEED) vy = 0;
    vx *= Math.max(0, 1 - material.floorFriction * dt);
  }
  return { body: { ...body, x, y, vx, vy }, impact };
};

export interface Sample { x: number; y: number; t: number }

/** Velocidad al soltar, con los movimientos de los últimos 100 ms (`t` en ms). */
export const throwVelocity = (samples: Sample[]): { vx: number; vy: number } => {
  const last = samples[samples.length - 1];
  const first = last ? samples.find((sample) => last.t - sample.t <= 100) : undefined;
  if (!first || !last || last.t === first.t) return { vx: 0, vy: 0 };
  const seconds = (last.t - first.t) / 1000;
  return { vx: clamp((last.x - first.x) / seconds, -MAX_SPEED, MAX_SPEED), vy: clamp((last.y - first.y) / seconds, -MAX_SPEED, MAX_SPEED) };
};

/** Jueguitos: sale para arriba y hacia el lado contrario de donde la tocaste. */
export const kick = (body: Body, pointerX: number): Body => ({ ...body, vy: -950, vx: clamp((body.x - pointerX) / body.r, -1, 1) * 320 });

/** Rebote contra un punto fijo (el borde del cesto). */
export const bounceOffPoint = (body: Body, px: number, py: number, bounce: number): Body => {
  const dx = body.x - px;
  const dy = body.y - py;
  const distance = Math.hypot(dx, dy);
  if (distance === 0 || distance >= body.r) return body;
  const nx = dx / distance;
  const ny = dy / distance;
  const speed = body.vx * nx + body.vy * ny;
  const push = speed < 0 ? (1 + bounce) * speed : 0;
  return { ...body, x: px + nx * body.r, y: py + ny * body.r, vx: body.vx - push * nx, vy: body.vy - push * ny };
};

export interface Hoop { x: number; y: number; width: number }

/** Entró: cruzó la boca del cesto cayendo. */
export const wentIn = (before: Body, after: Body, hoop: Hoop): boolean => before.y < hoop.y && after.y >= hoop.y && after.vy > 0 && after.x > hoop.x && after.x < hoop.x + hoop.width;

/**
 * Péndulo de Newton: ángulo (en grados) de cada bolita `time` segundos después de soltar `pulled` desde `side`.
 * Se van alternando el grupo de un lado y el del otro, cada vez con menos fuerza.
 */
export const cradleAngles = (count: number, pulled: number, side: 'left' | 'right', time: number, amplitude = 42, period = 1.3): number[] => {
  const swing = Math.cos((2 * Math.PI * time) / period);
  const angle = Math.abs(swing) * amplitude * Math.exp(-time * 0.09);
  const leftIsOut = side === 'left' ? swing >= 0 : swing < 0;
  return Array.from({ length: count }, (_, index) => {
    if (leftIsOut) return index < pulled ? angle : 0;
    return index >= count - pulled ? -angle : 0;
  });
};
