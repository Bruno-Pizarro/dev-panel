import { describe, expect, it } from 'vitest';
import { hitPoints, moveShip, pickTarget } from './ship';

const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });

describe('nave', () => {
  it('acelera hacia donde apretás, frena sola y no se sale', () => {
    let ship = moveShip({ x: 400, y: 300, vx: 0, vy: 0 }, 1, 0, 800, 600, 0.1);
    expect(ship.x).toBeGreaterThan(400);
    const speed = ship.vx;
    ship = moveShip(ship, 0, 0, 800, 600, 0.1);
    expect(ship.vx).toBeLessThan(speed);
    expect(moveShip({ x: 790, y: 300, vx: 900, vy: 0 }, 1, 0, 800, 600, 0.1)).toMatchObject({ x: 784, vx: 0 });
  });

  it('cae primero lo de arriba: el texto, después el botón y al final el fondo', () => {
    const card = { id: 'card', depth: 1, covered: 2, rect: rect(0, 0, 300, 200) };
    const button = { id: 'button', depth: 2, covered: 1, rect: rect(10, 10, 80, 30) };
    const label = { id: 'label', depth: 3, covered: 0, rect: rect(20, 15, 40, 20) };
    const all = [card, button, label];
    expect(pickTarget(all, 30, 20)?.id).toBe('label');
    // Lo que todavía tiene algo encima no recibe daño: el tiro sigue de largo.
    expect(pickTarget(all, 200, 150)).toBeNull();
    expect(pickTarget([card, { ...button, covered: 0 }], 30, 20)?.id).toBe('button');
    expect(pickTarget([{ ...card, covered: 0 }], 30, 20)?.id).toBe('card');
  });

  it('las cajas grandes aguantan más, con tope', () => {
    expect(hitPoints(rect(0, 0, 80, 30))).toBe(1);
    expect(hitPoints(rect(0, 0, 300, 200))).toBe(4);
    expect(hitPoints(rect(0, 0, 2000, 900))).toBe(10);
  });
});
