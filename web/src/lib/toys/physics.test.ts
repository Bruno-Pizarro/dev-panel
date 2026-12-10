import { describe, expect, it } from 'vitest';
import { bounceOffPoint, cradleAngles, kick, stepBody, throwVelocity, wentIn, type Body } from './physics';

const world = { width: 800, height: 600 };
const rubber = { gravity: 1000, bounce: 0.8, airDrag: 0, floorFriction: 0 };
const body = (over: Partial<Body> = {}): Body => ({ x: 400, y: 100, vx: 0, vy: 0, r: 20, ...over });

describe('stepBody', () => {
  it('cae por la gravedad y rebota en el piso perdiendo fuerza', () => {
    expect(stepBody(body(), rubber, world, 0.1).body.y).toBeGreaterThan(100);
    const hit = stepBody(body({ y: 579, vy: 500 }), rubber, world, 0.01);
    expect(hit.body.y).toBe(580);
    expect(hit.body.vy).toBeLessThan(0);
    expect(Math.abs(hit.body.vy)).toBeLessThan(510);
    expect(hit.impact).toBeGreaterThan(0);
  });

  it('no se sale por los costados y termina quieta', () => {
    expect(stepBody(body({ x: 21, vx: -500 }), rubber, world, 0.05).body).toMatchObject({ x: 20 });
    let current = body({ y: 560 });
    for (let i = 0; i < 600; i += 1) current = stepBody(current, rubber, world, 1 / 60).body;
    expect(current).toMatchObject({ y: 580, vy: 0 });
  });
});

describe('lanzar y patear', () => {
  it('usa solo los últimos 100 ms y limita la velocidad', () => {
    expect(throwVelocity([{ x: 0, y: 0, t: 0 }, { x: 500, y: 0, t: 500 }, { x: 550, y: 0, t: 550 }]).vx).toBe(1000);
    expect(throwVelocity([{ x: 0, y: 0, t: 0 }, { x: 9000, y: 0, t: 10 }]).vx).toBe(4200);
    expect(throwVelocity([{ x: 1, y: 1, t: 1 }])).toEqual({ vx: 0, vy: 0 });
  });

  it('la patada la manda arriba y lejos del puntero', () => {
    const kicked = kick(body(), 390);
    expect(kicked.vy).toBeLessThan(0);
    expect(kicked.vx).toBeGreaterThan(0);
  });
});

describe('cesto', () => {
  const hoop = { x: 600, y: 300, width: 100 };
  it('cuenta solo si cruza la boca cayendo', () => {
    expect(wentIn(body({ x: 650, y: 290 }), body({ x: 650, y: 310, vy: 100 }), hoop)).toBe(true);
    expect(wentIn(body({ x: 650, y: 310 }), body({ x: 650, y: 290, vy: -100 }), hoop)).toBe(false);
    expect(wentIn(body({ x: 500, y: 290 }), body({ x: 500, y: 310, vy: 100 }), hoop)).toBe(false);
  });

  it('rebota en el borde', () => {
    expect(bounceOffPoint(body({ x: 600, y: 290, vy: 200 }), 600, 300, 0.5).vy).toBeLessThan(0);
    expect(bounceOffPoint(body({ x: 100, y: 100, vy: 200 }), 600, 300, 0.5).vy).toBe(200);
  });
});

describe('cradleAngles', () => {
  it('sale un grupo de un lado y después el mismo número del otro', () => {
    const start = cradleAngles(5, 2, 'left', 0);
    expect(start.slice(0, 2).every((angle) => angle > 0)).toBe(true);
    expect(start.slice(2)).toEqual([0, 0, 0]);
    const other = cradleAngles(5, 2, 'left', 0.65);
    expect(other.slice(0, 3)).toEqual([0, 0, 0]);
    expect(other.slice(3).every((angle) => angle < 0)).toBe(true);
  });
});
