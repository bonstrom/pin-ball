/**
 * Confetti's special (issue 3b): a balloon tied low on the left. A ball that touches it is caught
 * with `capture()` (issue 1b's hold-and-release, so it counts as a ball on the table and the hold
 * always ends), carried straight up the clear column to `topY` in `BALLOON.liftMs`, and let go
 * with the small sideways drift `release` (to the right, into the open table); it scores
 * `SPECIAL.balloon`. The balloon then pops, and a new one inflates at the tie point over
 * `BALLOON.refillMs` (the cooldown). While it lifts or refills, other balls pass the spot freely.
 *
 * Where it goes: tied at `at` (68, 528) in Confetti's reserved column (x 36-100, y 180-560); the
 * ball rises from there to y 200, the balloon drawn just above it (so its top reaches y 160,
 * above the column's top; drawing only).
 *
 * Shots: `shot('balloon', '', ball)` on a catch. Event `balloon`. The sparkle passes it.
 */
import Matter from 'matter-js';
import { capture } from '../capture';
import { PHYSICS, SPECIAL } from '../config';
import type { Feature } from '../features';
import { CATEGORY, type Point, type SpecialSpec } from '../table';
import type { Ball, World } from '../world';
import { affected, affectedBalls, inPlay, specialSpec, touches } from './common';

const { Body } = Matter;

type Spec = Extract<SpecialSpec, { kind: 'balloon' }>;

export const BALLOON = {
  /** The ride from the tie point to the top. */
  liftMs: 1500,
  /** After letting go, the new balloon takes this long to inflate; until then nothing is caught. */
  refillMs: 6000,
  /** The held ball hangs this far below the balloon's centre (drawing). */
  hang: 32,
} as const;

export type BalloonPhase = 'ready' | 'lifting' | 'refilling';

export interface BalloonState {
  spec: Spec;
  phase: BalloonPhase;
  /** The ball being lifted, or null. */
  ball: Ball | null;
  /** Where the held ball is pinned (moved up each substep; `capture` reads it). */
  hold: Point;
  /** When the lift started, and the height it started from (where the ball touched). */
  liftedAt: number;
  fromY: number;
  /** When the new balloon is full again (phase `refilling`). */
  readyAt: number;
  /** Where and when the last ball was caught (for the points popup), or null. */
  caught: { x: number; y: number; at: number } | null;
  /** Where and when the last balloon popped (for the burst), or null. */
  popped: { x: number; y: number; at: number } | null;
}

const states = new WeakMap<World, BalloonState>();

/** Confetti's balloon, or null on any other table. */
export function balloonOf(world: World): BalloonState | null {
  return states.get(world) ?? null;
}

/** Where the lifted ball is `elapsed` ms into a ride from `fromY` (eased: slow start, slow stop). */
export function liftY(spec: Spec, fromY: number, elapsed: number): number {
  const k = Math.max(0, Math.min(1, elapsed / BALLOON.liftMs));
  const e = k * k * (3 - 2 * k);
  return fromY + (spec.topY - fromY) * e;
}

/** How full the balloon is, 0..1 (1 when it is ready or carrying a ball). */
export function balloonFill(world: World, state: BalloonState): number {
  if (state.phase !== 'refilling') return 1;
  return Math.max(0, 1 - (state.readyAt - world.time) / BALLOON.refillMs);
}

function build(world: World): void {
  const spec = specialSpec(world, 'balloon');
  if (!spec) {
    states.delete(world);
    return;
  }
  states.set(world, { spec, phase: 'ready', ball: null, hold: { ...spec.at }, liftedAt: 0, fromY: spec.at.y, readyAt: 0, caught: null, popped: null });
}

function letGo(world: World, state: BalloonState): void {
  state.phase = 'refilling';
  state.readyAt = world.time + BALLOON.refillMs;
  state.popped = { x: state.hold.x, y: state.hold.y - BALLOON.hang, at: world.time };
  state.ball = null;
}

/** Catches `ball` in the ready balloon and starts the ride. Returns whether it did. */
export function rideBalloon(world: World, ball: Ball): boolean {
  const state = states.get(world);
  if (!state || state.phase !== 'ready' || !affected(world, ball)) return false;
  // Held where it touched (the balloon's height, give or take its size), right under the string.
  const { at, r } = state.spec;
  const reach = r + PHYSICS.ballRadius;
  const hold = { x: at.x, y: Math.max(at.y - reach, Math.min(at.y + reach, ball.body.position.y)) };
  const caught = capture(world, ball, hold, BALLOON.liftMs, (b) => {
    Body.setVelocity(b.body, state.spec.release);
    if (state.ball === b) letGo(world, state);
  });
  if (!caught) return false;
  state.phase = 'lifting';
  state.ball = ball;
  state.hold = hold;
  state.liftedAt = world.time;
  state.fromY = hold.y;
  state.caught = { x: hold.x, y: hold.y, at: world.time };
  world.scorePoints(SPECIAL.balloon, 'ball', 'balloon');
  world.emit('balloon');
  world.shot('balloon', '', ball);
  return true;
}

function substep(world: World, subMs: number): void {
  const state = states.get(world);
  if (!state) return;
  if (state.phase === 'lifting') {
    const ball = state.ball;
    // The hold was dropped (the ball left through the door, or the game ended): pop the balloon.
    if (!ball || ball.state !== 'captured' || !world.balls.includes(ball)) {
      letGo(world, state);
      return;
    }
    // `capture` pins the ball to `hold` at the end of this substep's time.
    state.hold.y = liftY(state.spec, state.fromY, world.time + subMs - state.liftedAt);
    return;
  }
  if (state.phase === 'refilling') {
    if (world.time < state.readyAt) return;
    state.phase = 'ready';
  }
  if (!inPlay(world)) return;
  const { at, r } = state.spec;
  const ball = affectedBalls(world).find((b) => touches(b, at.x, at.y, r));
  if (ball) rideBalloon(world, ball);
}

/** `?special=now`: a full balloon, and the first ball caught in it straight away (a dev serve). */
export function balloonNow(world: World): void {
  const state = states.get(world);
  const ball = world.balls[0];
  if (!state || !ball) return;
  if (state.phase === 'refilling') state.phase = 'ready';
  Body.setPosition(ball.body, { ...state.spec.at });
  Body.setVelocity(ball.body, { x: 0, y: 0 });
  // It is in the playfield now: the gate closes behind it.
  ball.body.collisionFilter.mask! |= CATEGORY.GATE;
  if (world.game.status === 'ready') world.game.status = 'playing';
  rideBalloon(world, ball);
}

export const balloon: Feature = { onBuildLevel: build, onSubstep: substep };
