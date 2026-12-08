/**
 * Gale's special (issue 3b): every 12-18 s a gust blows for 3 s, left or right, announced 1 s
 * ahead by streaks (and the `gust` sound). While it blows, every live lower-layer ball above
 * `maxY` (620) is pushed sideways with up to `WIND.accel` px/frame².
 *
 * Fairness: the push never reaches a ball near the flippers (full strength only above y 420, it
 * fades out from there to `maxY` and is zero below, so a ball falling into the flipper area
 * carries little sideways speed from it); it fades out near the wall the wind blows towards
 * (zero within `WIND.wallGap` px of it), so a ball is never pinned to a side wall and slid into an
 * outlane; and it only drives a ball up to the wind's own speed (`WIND.drift` px/frame sideways),
 * never faster. A ball in the plunger lane is not pushed. (The issue's first numbers, a 60 px
 * fade, a 30 px wall gap and a 4 px/frame drift, sent more falling balls into the outlanes than
 * still air in `wind.test.ts`; these do not.)
 *
 * Where it goes: the wind blows over the whole table above y 620; the streaks that show it are
 * drawn in Gale's reserved zones either side of the funnel (x 130-205 and 405-495, y 290-430).
 *
 * The timing comes from a seeded random source (`seedWind`), so tests and the bot repeat.
 * Shots: `shot('gust', 'left' | 'right', null)` when a gust starts blowing (no ball made it).
 */
import Matter from 'matter-js';
import { PHYSICS, TABLE } from '../config';
import type { Feature } from '../features';
import type { SpecialSpec } from '../table';
import type { World } from '../world';
import { affectedBalls, inPlay, seeded, specialSpec } from './common';

const { Body } = Matter;

type Spec = Extract<SpecialSpec, { kind: 'wind' }>;

export const WIND = {
  /** Gusts start this far apart: at least `minGapMs`, plus up to `spreadMs`. */
  minGapMs: 12000,
  spreadMs: 6000,
  /** Streaks announce a gust this long before it blows. */
  warnMs: 1000,
  blowMs: 3000,
  /** The sideways push, px per (1/60 s)². */
  accel: 0.12,
  /** The wind's own speed: it never pushes a ball sideways faster than this (px per 1/60 s). */
  drift: 3.5,
  /** The push fades out over this many px above `maxY`. */
  fadeY: 200,
  /** No push within this many px of the wall the wind blows towards; full strength `wallFade` px further out. */
  wallGap: 40,
  wallFade: 60,
  /** The seed of a new table's gusts (the level is added). */
  seed: 4242,
} as const;

export type WindPhase = 'calm' | 'warning' | 'blowing';

export interface WindState {
  spec: Spec;
  rnd: () => number;
  /** When the next (or current) gust starts blowing. */
  gustAt: number;
  /** -1 = blowing left, 1 = blowing right (set when its warning starts). */
  dir: -1 | 1;
  /** Gusts that have blown on this table. */
  gusts: number;
}

const states = new WeakMap<World, WindState>();

/** Gale's wind, or null on any other table. */
export function windOf(world: World): WindState | null {
  return states.get(world) ?? null;
}

/** What the wind is doing now. */
export function windPhase(world: World, state: WindState): WindPhase {
  const t = world.time - state.gustAt;
  if (t >= 0 && t < WIND.blowMs) return 'blowing';
  if (t < 0 && t >= -WIND.warnMs) return 'warning';
  return 'calm';
}

/** How strongly a ball at (x, y) is pushed by a gust blowing `dir`, 0..1 (before the speed cap). */
export function windStrength(spec: Spec, dir: -1 | 1, x: number, y: number): number {
  if (y >= spec.maxY || x >= TABLE.laneWallX) return 0;
  const fy = Math.min(1, (spec.maxY - y) / WIND.fadeY);
  const toWall = dir < 0 ? x - TABLE.left : TABLE.laneWallX - x;
  const fw = Math.max(0, Math.min(1, (toWall - PHYSICS.ballRadius - WIND.wallGap) / WIND.wallFade));
  return fy * fw;
}

function schedule(state: WindState, after: number): void {
  state.gustAt = after + WIND.minGapMs + state.rnd() * WIND.spreadMs;
  state.dir = state.rnd() < 0.5 ? -1 : 1;
}

/** Restarts the table's gusts from `seed` (tests); the first gust comes 12-18 s from now. */
export function seedWind(world: World, seed: number): void {
  const state = states.get(world);
  if (!state) return;
  state.rnd = seeded(seed);
  schedule(state, world.time);
}

function build(world: World): void {
  const spec = specialSpec(world, 'wind');
  if (!spec) {
    states.delete(world);
    return;
  }
  const state: WindState = { spec, rnd: seeded(WIND.seed + world.game.level), gustAt: 0, dir: 1, gusts: 0 };
  schedule(state, world.time);
  states.set(world, state);
}

function substep(world: World, subMs: number): void {
  const state = states.get(world);
  if (!state) return;
  const t = world.time - state.gustAt;
  if (t >= WIND.blowMs) {
    schedule(state, state.gustAt);
    return;
  }
  // The warning's first substep: the streaks start and the gust is heard coming.
  if (t >= -WIND.warnMs && t < -WIND.warnMs + subMs && inPlay(world)) world.emit('gust');
  if (t < 0) return;
  if (t < subMs) {
    state.gusts += 1;
    world.shot('gust', state.dir < 0 ? 'left' : 'right', null);
  }
  if (!inPlay(world)) return;
  const dv = (WIND.accel * subMs) / PHYSICS.stepMs;
  for (const ball of affectedBalls(world)) {
    const { x, y } = ball.body.position;
    const k = windStrength(state.spec, state.dir, x, y);
    if (k <= 0) continue;
    // `getVelocity` / `setVelocity` work in px per 1/60 s, like everything here.
    const v = Body.getVelocity(ball.body);
    const along = v.x * state.dir;
    if (along >= WIND.drift) continue;
    const push = Math.min(dv * k, WIND.drift - along);
    Body.setVelocity(ball.body, { x: v.x + push * state.dir, y: v.y });
  }
}

/** `?special=now`: a gust starts blowing now. */
export function gustNow(world: World): void {
  const state = states.get(world);
  if (!state) return;
  state.gustAt = world.time;
  world.emit('gust');
}

export const wind: Feature = { onBuildLevel: build, onSubstep: substep };
