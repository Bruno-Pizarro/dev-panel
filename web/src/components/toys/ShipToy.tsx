import { useEffect, useRef, useState } from 'react';
import { useFrame, useToyBest } from '../../lib/toys/hooks';
import { hitPoints, moveShip, pickTarget, type Rect, type Ship } from '../../lib/toys/ship';

interface Target { node: HTMLElement; rect: Rect; depth: number; covered: number; under: Target[]; hp: number; color: string }
interface Dot { x: number; y: number; vx: number; vy: number; life: number; color: string }

const BULLET_SPEED = 1100;
const FIRE_EVERY = 0.12;
/** Se ven aunque no tengan fondo ni borde. */
const PIECE_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'IMG', 'SVG', 'CANVAS']);
const TEXT_PIECE = 'data-ship-text';
const MOVES: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };

const isClear = (color: string) => color === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(color) || color.endsWith('/ 0)');

/** Envuelve cada texto suelto en su propio elemento, para poder romperlo antes que el botón o la caja que lo tiene. */
const splitTexts = (root: HTMLElement) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    if (!text.textContent?.trim() || text.parentElement?.closest('svg, textarea, select, style')) continue;
    const piece = document.createElement('span');
    piece.setAttribute(TEXT_PIECE, '');
    text.replaceWith(piece);
    piece.appendChild(text);
  }
};

/**
 * Copia viva de la pantalla: se destruye la copia y el panel real queda intacto. Va `inert` (sin foco ni clics) y sin `name`
 * (para que los radios copiados no desmarquen a los originales) ni iframes.
 */
const copyScreen = (stage: HTMLElement): Target[] => {
  const source = document.getElementById('root');
  if (!source) return [];
  const copy = source.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.setAttribute('inert', '');
  copy.querySelectorAll('iframe').forEach((frame) => frame.replaceWith(document.createElement('div')));
  copy.querySelectorAll('[name]').forEach((node) => node.removeAttribute('name'));
  copy.querySelectorAll('[autofocus]').forEach((node) => node.removeAttribute('autofocus'));
  const box = source.getBoundingClientRect();
  Object.assign(copy.style, { position: 'absolute', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  stage.replaceChildren(copy);

  // El desplazamiento de las zonas con scroll no se copia solo.
  const originals = source.querySelectorAll<HTMLElement>('*');
  const copies = copy.querySelectorAll<HTMLElement>('*');
  if (originals.length === copies.length) {
    originals.forEach((node, index) => {
      if (node.scrollTop || node.scrollLeft) copies[index]!.scrollTo(node.scrollLeft, node.scrollTop);
    });
  }

  splitTexts(copy);

  const screen = window.innerWidth * window.innerHeight;
  const targets: Target[] = [];
  const byNode = new Map<Element, Target>();
  // En orden de documento: los contenedores se registran antes que lo que tienen adentro.
  copy.querySelectorAll<HTMLElement>('*').forEach((node) => {
    const tag = node.tagName.toUpperCase();
    if (tag !== 'SVG' && node.closest('svg')) return;
    const rect = node.getBoundingClientRect();
    if (rect.width < 6 || rect.height < 6 || rect.width * rect.height > screen * 0.4) return;
    if (rect.right < 0 || rect.bottom < 0 || rect.left > window.innerWidth || rect.top > window.innerHeight) return;
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.opacity === '0') return;
    const piece = node.hasAttribute(TEXT_PIECE) || PIECE_TAGS.has(tag);
    const framed = !isClear(style.backgroundColor) || style.backgroundImage !== 'none' || parseFloat(style.borderTopWidth) > 0 || parseFloat(style.borderBottomWidth) > 0;
    if (!piece && !framed) return;
    const under: Target[] = [];
    let depth = 0;
    for (let parent = node.parentElement; parent && parent !== copy; parent = parent.parentElement) {
      depth += 1;
      const found = byNode.get(parent);
      if (found) under.push(found);
    }
    under.forEach((below) => { below.covered += 1; });
    const target: Target = { node, rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, depth, covered: 0, under, hp: piece ? 1 : hitPoints(rect), color: piece ? style.color : isClear(style.backgroundColor) ? style.borderTopColor : style.backgroundColor };
    byNode.set(node, target);
    targets.push(target);
  });
  return targets;
};

/** El elemento destruido cae girando (si no es enorme y el sistema no pide menos movimiento). */
const drop = (stage: HTMLElement, target: Target) => {
  const { rect, node } = target;
  if (rect.width * rect.height > 60_000 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ghost = node.cloneNode(true) as HTMLElement;
  const style = getComputedStyle(node);
  Object.assign(ghost.style, { position: 'absolute', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0', font: style.font, color: style.color, pointerEvents: 'none' });
  stage.appendChild(ghost);
  const spin = (Math.random() - 0.5) * 140;
  ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${spin}px, ${180 + Math.random() * 160}px) rotate(${spin}deg)`, opacity: 0 }], { duration: 800, easing: 'cubic-bezier(.4,0,1,1)' }).onfinish = () => ghost.remove();
};

export const ShipToy = ({ onClose }: { onClose: () => void }) => {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const targets = useRef<Target[]>([]);
  const ship = useRef<Ship>({ x: window.innerWidth / 2, y: window.innerHeight - 80, vx: 0, vy: 0 });
  const aim = useRef({ x: window.innerWidth / 2, y: 0 });
  const keys = useRef(new Set<string>());
  const firing = useRef(false);
  const cooldown = useRef(0);
  const bullets = useRef<Dot[]>([]);
  const dots = useRef<Dot[]>([]);
  const [destroyed, setDestroyed] = useState(0);
  const [total, setTotal] = useState(0);
  const [best, saveBest] = useToyBest('ship');
  const count = useRef(0);
  const close = useRef(onClose);
  close.current = onClose;

  const rebuild = () => {
    if (!stage.current) return;
    targets.current = copyScreen(stage.current);
    bullets.current = [];
    dots.current = [];
    count.current = 0;
    setDestroyed(0);
    setTotal(targets.current.length);
  };

  useEffect(() => {
    rebuild();
    // En captura y cortando la propagación: ningún atajo del panel se entera mientras se juega.
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      const key = event.key.toLowerCase();
      const down = event.type === 'keydown';
      if (key === 'escape') {
        event.preventDefault();
        if (down) close.current();
        return;
      }
      // Los atajos del navegador (recargar, cerrar pestaña…) siguen funcionando.
      if (event.ctrlKey || event.metaKey) {
        if (key === 'k') event.preventDefault();
        return;
      }
      if (key === 'f5' || key === 'f12') return;
      event.preventDefault();
      if (key === 'r' && down) rebuild();
      if (down) keys.current.add(key);
      else keys.current.delete(key);
    };
    const release = () => {
      keys.current.clear();
      firing.current = false;
    };
    (document.activeElement as HTMLElement | null)?.blur();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', release);
    window.addEventListener('pointerup', release);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', release);
      window.removeEventListener('pointerup', release);
    };
  }, []);

  const explode = (x: number, y: number, color: string, amount: number) => {
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 320;
      dots.current.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.3 + Math.random() * 0.5, color });
    }
  };

  const hit = (target: Target, x: number, y: number) => {
    target.hp -= 1;
    explode(x, y, target.color, 5);
    if (target.hp > 0) {
      target.node.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(3px,-2px)' }, { transform: 'translate(0,0)' }], { duration: 90 });
      return;
    }
    if (stage.current) drop(stage.current, target);
    target.node.style.visibility = 'hidden';
    targets.current = targets.current.filter((other) => other !== target);
    // Lo que estaba debajo queda un paso más cerca de poder romperse.
    target.under.forEach((below) => { below.covered -= 1; });
    explode(target.rect.left + target.rect.width / 2, target.rect.top + target.rect.height / 2, target.color, 18);
    count.current += 1;
    setDestroyed(count.current);
    saveBest(count.current);
  };

  useFrame((seconds) => {
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!surface || !context) return;
    if (surface.width !== window.innerWidth || surface.height !== window.innerHeight) {
      surface.width = window.innerWidth;
      surface.height = window.innerHeight;
    }
    let dx = 0;
    let dy = 0;
    for (const key of keys.current) {
      dx += MOVES[key]?.[0] ?? 0;
      dy += MOVES[key]?.[1] ?? 0;
    }
    ship.current = moveShip(ship.current, Math.sign(dx), Math.sign(dy), surface.width, surface.height, seconds);
    const { x, y } = ship.current;
    const angle = Math.atan2(aim.current.y - y, aim.current.x - x);

    cooldown.current -= seconds;
    if ((firing.current || keys.current.has(' ')) && cooldown.current <= 0) {
      cooldown.current = FIRE_EVERY;
      bullets.current.push({ x: x + Math.cos(angle) * 20, y: y + Math.sin(angle) * 20, vx: Math.cos(angle) * BULLET_SPEED, vy: Math.sin(angle) * BULLET_SPEED, life: 2, color: '#fff' });
    }

    context.clearRect(0, 0, surface.width, surface.height);
    const accent = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '129 140 248'})`;

    bullets.current = bullets.current.filter((bullet) => {
      bullet.life -= seconds;
      // De a pasos cortos: de un cuadro al otro la bala saltaría los renglones finos.
      const steps = Math.max(1, Math.ceil((BULLET_SPEED * seconds) / 5));
      for (let step = 0; step < steps; step += 1) {
        bullet.x += (bullet.vx * seconds) / steps;
        bullet.y += (bullet.vy * seconds) / steps;
        const target = pickTarget(targets.current, bullet.x, bullet.y);
        if (target) {
          hit(target, bullet.x, bullet.y);
          return false;
        }
      }
      if (bullet.life <= 0 || bullet.x < 0 || bullet.y < 0 || bullet.x > surface.width || bullet.y > surface.height) return false;
      context.fillStyle = accent;
      context.beginPath();
      context.arc(bullet.x, bullet.y, 3.5, 0, Math.PI * 2);
      context.fill();
      return true;
    });

    dots.current = dots.current.filter((dot) => {
      dot.life -= seconds;
      dot.vy += 500 * seconds;
      dot.x += dot.vx * seconds;
      dot.y += dot.vy * seconds;
      if (dot.life <= 0) return false;
      context.globalAlpha = Math.min(1, dot.life * 2);
      context.fillStyle = dot.color;
      context.fillRect(dot.x - 2, dot.y - 2, 4, 4);
      context.globalAlpha = 1;
      return true;
    });

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    if (dx || dy) {
      context.fillStyle = '#fb923c';
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-22 - Math.random() * 10, 0);
      context.lineTo(-12, 6);
      context.fill();
    }
    context.fillStyle = accent;
    context.strokeStyle = '#fff';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-14, -14);
    context.lineTo(-7, 0);
    context.lineTo(-14, 14);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  });

  const point = (event: React.PointerEvent) => { aim.current = { x: event.clientX, y: event.clientY }; };

  return (
    <div className="pointer-events-auto fixed inset-0 z-[100] cursor-crosshair touch-none select-none overflow-hidden bg-bg" role="application" aria-label="Nave destructora" onPointerMove={point} onPointerDown={(event) => { event.preventDefault(); point(event); firing.current = true; }}>
      {/* `isolate`: los z-index de la copia quedan adentro y no tapan la nave ni el marcador. */}
      <div ref={stage} className="ship-copy pointer-events-none absolute inset-0 isolate z-0" aria-hidden />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 z-10" />
      <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 cursor-default items-center gap-4 whitespace-nowrap rounded-full border border-accent bg-surface px-4 py-2 text-sm shadow-xl" onPointerDown={(event) => event.stopPropagation()}>
        <span className="font-semibold tabular-nums">{destroyed}/{total} destruidos</span>
        <span className="text-muted">Récord {best}</span>
        <span className="hidden text-muted lg:inline">WASD o flechas mueven · clic o espacio disparan · R reconstruye</span>
        <button type="button" onClick={onClose} className="rounded-md border border-line px-2 py-0.5 hover:bg-surface-2">Salir (Esc)</button>
      </div>
    </div>
  );
};
