/**
 * Crystal's special (issue 3b): a prism near the top left. A ball or the magic sparkle passing
 * over it lights "double points" for `PRISM.litMs` through `world.setMultiplier('prism', 2)`, which
 * multiplies with everything else (with a multiball's ×2 it makes ×4). When it goes out the prism
 * rests for `PRISM.cooldownMs` before it can be lit again. Lighting it scores `SPECIAL.prism`.
 *
 * The prism is a sensor worked out from positions, not a body: the ball rolls over it like a
 * rollover, so it never blocks the way to the door. It sits at `at` (185, 160), inside Crystal's
 * reserved zone (x 120-250, y 120-200).
 *
 * Shots: `shot('prism', '', ball)` when it lights (ball null for the sparkle). Event `prism`.
 */
import { BULLET, SPECIAL } from '../config';
import type { Feature } from '../features';
import type { SpecialSpec } from '../table';
import type { Ball, World } from '../world';
import { affectedBalls, inPlay, specialSpec, touches } from './common';

type Spec = Extract<SpecialSpec, { kind: 'prism' }>;

export const PRISM = {
  /** Double points last this long. */
  litMs: 10000,
  /** Then the prism rests this long. */
  cooldownMs: 20000,
  /** The multiplier it lights (`world.multipliers.get('prism')`). */
  multiplier: 2,
} as const;

export type PrismPhase = 'ready' | 'lit' | 'resting';

export interface PrismState {
  spec: Spec;
  phase: PrismPhase;
  /** End of the current `lit` or `resting` phase (`world.time`). */
  until: number;
  /** When it was last lit (a new object each time, for the burst), or null. */
  lit: { at: number } | null;
}

const states = new WeakMap<World, PrismState>();

/** Crystal's prism, or null on any other table. */
export function prismOf(world: World): PrismState | null {
  return states.get(world) ?? null;
}

/** Milliseconds of double points left (0 when not lit). */
export function prismLeftMs(world: World): number {
  const state = states.get(world);
  return state?.phase === 'lit' ? Math.max(0, state.until - world.time) : 0;
}

function build(world: World): void {
  const spec = specialSpec(world, 'prism');
  if (spec) states.set(world, { spec, phase: 'ready', until: 0, lit: null });
  else states.delete(world);
}

/** Lights the prism if it is ready. Returns whether it did. */
export function lightPrism(world: World, ball: Ball | null = null): boolean {
  const state = states.get(world);
  if (!state || state.phase !== 'ready') return false;
  world.scorePoints(SPECIAL.prism, ball ? 'ball' : 'bullet', 'prism');
  state.phase = 'lit';
  state.until = world.time + PRISM.litMs;
  state.lit = { at: world.time };
  world.setMultiplier('prism', PRISM.multiplier);
  world.emit('prism');
  world.shot('prism', '', ball);
  return true;
}

function substep(world: World): void {
  const state = states.get(world);
  if (!state) return;
  if (state.phase === 'lit' && world.time >= state.until) {
    world.clearMultiplier('prism');
    state.phase = 'resting';
    state.until = world.time + PRISM.cooldownMs;
  }
  if (state.phase === 'resting' && world.time >= state.until) state.phase = 'ready';
  if (state.phase !== 'ready' || !inPlay(world)) return;
  const { at, r } = state.spec;
  const ball = affectedBalls(world).find((b) => touches(b, at.x, at.y, r));
  if (ball) {
    lightPrism(world, ball);
    return;
  }
  if (world.bullets.some((b) => Math.hypot(b.body.position.x - at.x, b.body.position.y - at.y) < r + BULLET.radius)) lightPrism(world, null);
}

/** `?special=now`: the prism lights at once (even if it was resting). */
export function prismNow(world: World): void {
  const state = states.get(world);
  if (!state) return;
  if (state.phase === 'resting') state.phase = 'ready';
  lightPrism(world, null);
}

export const prism: Feature = { onBuildLevel: build, onSubstep: substep };
