/**
 * Small pre-drawn images for the pony specials (issue 3b). The specials draw every frame, so their
 * soft shapes (gradients, glows) are drawn once per theme into an offscreen canvas and stamped with
 * one `drawImage` per frame instead of being rebuilt each time (see the draw budget in
 * `src/perf-budget.test.ts`).
 */
import { scoreMultiplier } from '../../scoring';
import { rgba, type Theme } from '../../theme';
import type { World } from '../../world';

/** Sprites are drawn at this many canvas pixels per table pixel: sharp at the capped pixel ratio of 2. */
const RESOLUTION = 3;

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Size in table pixels. */
  w: number;
  h: number;
}

const cache = new WeakMap<Theme, Map<string, Sprite>>();

/**
 * The sprite `key` for `theme`, drawn on first use by `paint` in a `w` × `h` box of table pixels
 * with the origin at its centre.
 */
export function sprite(theme: Theme, key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): Sprite {
  let sprites = cache.get(theme);
  if (!sprites) {
    sprites = new Map();
    cache.set(theme, sprites);
  }
  let s = sprites.get(key);
  if (!s) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * RESOLUTION);
    canvas.height = Math.ceil(h * RESOLUTION);
    const c = canvas.getContext('2d')!;
    c.setTransform(RESOLUTION, 0, 0, RESOLUTION, (w * RESOLUTION) / 2, (h * RESOLUTION) / 2);
    paint(c);
    s = { canvas, w, h };
    sprites.set(key, s);
  }
  return s;
}

/** Stamps `s` centred on (x, y), scaled by `k`. */
export function stamp(c: CanvasRenderingContext2D, s: Sprite, x: number, y: number, k = 1): void {
  c.drawImage(s.canvas, x - (s.w * k) / 2, y - (s.h * k) / 2, s.w * k, s.h * k);
}

/** A soft round glow of `color` (#rrggbb), fading out over radius `r` (for halos behind a special). */
export function haloSprite(theme: Theme, color: string, r: number, alpha = 0.7): Sprite {
  return sprite(theme, `halo:${color}:${r}:${alpha}`, r * 2, r * 2, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.45, rgba(color, alpha * 0.45));
    g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
  });
}

const seen = new WeakSet<object>();

/**
 * True the first time it is asked about `event` (an object a special makes once per catch, pop or
 * pass), so a burst and a points popup are made once however many frames show it.
 */
export function firstSight(event: object | null): event is object {
  if (!event || seen.has(event)) return false;
  seen.add(event);
  return true;
}

/** The points an award of `base` brings right now (every multiplier included), as popup text. */
export function plusPoints(world: World, base: number): string {
  return `+${(base * scoreMultiplier(world.game, world.multipliers)).toLocaleString('en-US')}`;
}
