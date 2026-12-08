/**
 * Buttercup's special (issue 3b): butterflies drift across the open middle of the table on slow
 * curves. They are sensors worked out from positions (no bodies): the ball, or the magic sparkle,
 * passes through one and catches it for `SPECIAL.butterfly` points; it bursts into sparkles and a
 * new one flutters in from the side of its area `BUTTERFLY.backMs` later.
 *
 * Where they go: each one follows its own Lissajous curve inside the layout's `area` (Buttercup's
 * reserved zone, x 140-440, y 350-435), kept `BUTTERFLY.margin` px inside its edges. Only while
 * fluttering back in does a butterfly come from just outside the area's left or right edge (drawn,
 * not catchable).
 *
 * Shots: `shot('butterfly', index, ball)` per catch (ball null for the sparkle). Event `butterfly`.
 */
import { BULLET, PHYSICS, SPECIAL } from '../config';
import type { Feature } from '../features';
import type { Point, SpecialSpec } from '../table';
import type { Ball, World } from '../world';
import { affectedBalls, inPlay, specialSpec } from './common';

type Spec = Extract<SpecialSpec, { kind: 'butterflies' }>;

export const BUTTERFLY = {
  /** Catch radius of a butterfly (the ball's radius is added). */
  r: 15,
  /** A caught butterfly is replaced this long after. */
  backMs: 5000,
  /** How long the new one takes to flutter in from the side; it can be caught once it is in. */
  arriveMs: 900,
  /** The curves stay this far inside the area. */
  margin: 14,
  /** Per butterfly: the periods of its sideways and up-and-down sways (ms), and their phases. */
  paths: [
    { px: 11000, py: 3700, fx: 0, fy: 0.5 },
    { px: 13000, py: 4300, fx: 2.1, fy: 2.6 },
    { px: 9500, py: 3100, fx: 4.2, fy: 1.2 },
    { px: 12100, py: 3900, fx: 1.1, fy: 3.7 },
  ],
} as const;

export interface Butterfly {
  index: number;
  /** Caught and away until this time (`world.time`); 0 while flying. */
  backAt: number;
  /** Where and when it was last caught (for the burst), or null. */
  caught: { x: number; y: number; at: number } | null;
}

export interface ButterflyState {
  spec: Spec;
  flies: Butterfly[];
}

const states = new WeakMap<World, ButterflyState>();

/** The butterflies of the current table, or null when it has none. */
export function butterfliesOf(world: World): ButterflyState | null {
  return states.get(world) ?? null;
}

/** Where butterfly `index` is on its curve at `timeMs` (pure). */
export function butterflyPosition(spec: Spec, index: number, timeMs: number): Point {
  const { x, y, w, h } = spec.area;
  const p = BUTTERFLY.paths[index % BUTTERFLY.paths.length]!;
  const ax = w / 2 - BUTTERFLY.margin;
  const ay = h / 2 - BUTTERFLY.margin;
  return {
    x: x + w / 2 + ax * Math.sin((2 * Math.PI * timeMs) / p.px + p.fx),
    y: y + h / 2 + ay * Math.sin((2 * Math.PI * timeMs) / p.py + p.fy),
  };
}

/**
 * Where a butterfly is drawn now and how far it is in (0 = away, 1 = flying on its curve). While
 * fluttering back it comes in from beyond the nearer side of the area.
 */
export function butterflyView(world: World, state: ButterflyState, fly: Butterfly): { at: Point; k: number } {
  const at = butterflyPosition(state.spec, fly.index, world.time);
  if (fly.backAt === 0) return { at, k: 1 };
  const since = world.time - fly.backAt;
  if (since < 0) return { at, k: 0 };
  const k = Math.min(1, since / BUTTERFLY.arriveMs);
  const { x, w } = state.spec.area;
  const fromX = at.x < x + w / 2 ? x - 30 : x + w + 30;
  const e = 1 - (1 - k) * (1 - k);
  return { at: { x: fromX + (at.x - fromX) * e, y: at.y - 30 * (1 - e) * Math.sin(k * Math.PI) }, k };
}

/** True when the butterfly is on its curve and can be caught. */
function catchable(world: World, fly: Butterfly): boolean {
  if (fly.backAt === 0) return true;
  if (world.time < fly.backAt + BUTTERFLY.arriveMs) return false;
  fly.backAt = 0;
  return true;
}

function build(world: World): void {
  const spec = specialSpec(world, 'butterflies');
  if (!spec) {
    states.delete(world);
    return;
  }
  states.set(world, { spec, flies: Array.from({ length: spec.count }, (_, index) => ({ index, backAt: 0, caught: null })) });
}

function catchFly(world: World, fly: Butterfly, at: Point, ball: Ball | null): void {
  fly.backAt = world.time + BUTTERFLY.backMs;
  fly.caught = { x: at.x, y: at.y, at: world.time };
  world.scorePoints(SPECIAL.butterfly, ball ? 'ball' : 'bullet', 'butterfly');
  world.emit('butterfly');
  world.shot('butterfly', String(fly.index), ball);
}

/** Every substep: a ball or sparkle passing through a flying butterfly catches it. */
function substep(world: World): void {
  const state = states.get(world);
  if (!state || !inPlay(world)) return;
  const balls = affectedBalls(world);
  for (const fly of state.flies) {
    if (!catchable(world, fly)) continue;
    const at = butterflyPosition(state.spec, fly.index, world.time);
    const ball = balls.find((b) => Math.hypot(b.body.position.x - at.x, b.body.position.y - at.y) < BUTTERFLY.r + PHYSICS.ballRadius);
    if (ball) {
      catchFly(world, fly, at, ball);
      continue;
    }
    const bullet = world.bullets.find((b) => Math.hypot(b.body.position.x - at.x, b.body.position.y - at.y) < BUTTERFLY.r + BULLET.radius);
    if (bullet) catchFly(world, fly, at, null);
  }
}

/** `?special=now`: every butterfly that is away flutters back in at once. */
export function butterfliesNow(world: World): void {
  const state = states.get(world);
  if (!state) return;
  for (const fly of state.flies) if (fly.backAt > world.time) fly.backAt = world.time;
}

export const butterflies: Feature = { onBuildLevel: build, onSubstep: substep };
