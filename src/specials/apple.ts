/**
 * Cider's special (issue 3b): every `everyHits`-th ball hit on the apple-tree bumpers shakes loose
 * an apple. It falls straight down at a steady, slow speed (`APPLE.speed`); a ball touching it
 * before it reaches `toY` (above the flippers) catches it for `SPECIAL.apple` points, otherwise it
 * fades. One apple at a time: hits while one falls do not count. The apple is a sensor worked out
 * from positions, not a body, so it never blocks or deflects the ball (the door shot included).
 *
 * Where it goes: it starts under the tree at `fromY` (345, just below the lowest tree bumper and
 * above the reserved fall line), at the x of the ball that shook it, clamped to `x0`..`x1`
 * (165-225, inside Cider's reserved fall line x 150-240), and falls to `toY` (640).
 *
 * Shots: `shot('appleDrop', '', ball)` when one falls, `shot('apple', '', ball)` on a catch.
 * Events `appleDrop`, `appleCatch`. The magic sparkle neither shakes nor catches it.
 */
import { PHYSICS, SPECIAL } from '../config';
import type { Feature } from '../features';
import type { SpecialSpec } from '../table';
import type { Ball, World } from '../world';
import { affectedBalls, inPlay, specialSpec, touches } from './common';

type Spec = Extract<SpecialSpec, { kind: 'apple' }>;

export const APPLE = {
  /** Catch radius (the ball's radius is added). */
  r: 12,
  /** Falling speed, px per 1/60 s: the fall from 345 to 640 takes about 4 s. */
  speed: 1.2,
  /** A missed apple fades out over this long at the bottom. */
  fadeMs: 600,
} as const;

export interface Apple {
  x: number;
  y: number;
  /** When it reached the bottom and started to fade, or null while falling. */
  fadingAt: number | null;
}

export interface AppleState {
  spec: Spec;
  /** Ball hits on the tree since the last apple fell. */
  hits: number;
  apple: Apple | null;
  /** The last catch (for the burst), or null. */
  caught: { x: number; y: number; at: number } | null;
}

const states = new WeakMap<World, AppleState>();

/** Cider's apple tree, or null on any other table. */
export function appleOf(world: World): AppleState | null {
  return states.get(world) ?? null;
}

function build(world: World): void {
  const spec = specialSpec(world, 'apple');
  if (spec) states.set(world, { spec, hits: 0, apple: null, caught: null });
  else states.delete(world);
}

/** Drops an apple at `x` (clamped to the fall line) if none is falling. Returns whether it did. */
export function dropApple(world: World, x = 195, ball: Ball | null = null): boolean {
  const state = states.get(world);
  if (!state || state.apple) return false;
  const { x0, x1, fromY } = state.spec;
  state.apple = { x: Math.max(x0, Math.min(x1, x)), y: fromY, fadingAt: null };
  state.hits = 0;
  world.emit('appleDrop');
  world.shot('appleDrop', '', ball);
  return true;
}

function onShot(world: World, kind: string, id: string, ball: Ball | null): void {
  const state = states.get(world);
  if (!state || kind !== 'bumper' || !ball || !inPlay(world)) return;
  if (state.apple || !state.spec.tree.includes(Number(id))) return;
  state.hits += 1;
  if (state.hits >= state.spec.everyHits) dropApple(world, ball.body.position.x, ball);
}

function substep(world: World, subMs: number): void {
  const state = states.get(world);
  const apple = state?.apple;
  if (!state || !apple) return;
  if (apple.fadingAt !== null) {
    if (world.time - apple.fadingAt >= APPLE.fadeMs) state.apple = null;
    return;
  }
  if (!inPlay(world)) return;
  apple.y = Math.min(state.spec.toY, apple.y + (APPLE.speed * subMs) / PHYSICS.stepMs);
  const ball = affectedBalls(world).find((b) => touches(b, apple.x, apple.y, APPLE.r));
  if (ball) {
    state.caught = { x: apple.x, y: apple.y, at: world.time };
    state.apple = null;
    world.scorePoints(SPECIAL.apple, 'ball', 'apple');
    world.emit('appleCatch');
    world.shot('apple', '', ball);
    return;
  }
  if (apple.y >= state.spec.toY) apple.fadingAt = world.time;
}

export const apple: Feature = { onBuildLevel: build, onShot, onSubstep: substep };
