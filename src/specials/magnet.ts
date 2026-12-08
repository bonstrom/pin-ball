/**
 * Nova's special (issue 3b): a star magnet. A ball whose centre comes within `r` of it is pulled
 * into a circular orbit of radius `orbit` round the star (one ball at a time) and flung out after
 * at most one turn, scoring `SPECIAL.magnet` per pass. Then that ball is left alone for
 * `MAGNET.cooldownMs`.
 *
 * Fairness: a pass ends after at most `MAGNET.maxHoldMs` (1.3 s; the issue's limit is 1.5 s) or one
 * full turn, whichever comes first, and the ball is let go as soon as it has gone three-eighths
 * round and is heading up the table, so it is flung upwards, away from the flippers and outlanes. The
 * magnet ignores a flipped ball heading for the open final star. A second ball passes through the
 * field untouched while another is in orbit.
 *
 * Where it goes: the star sits at `at` (300, 290), the centre of Nova's reserved circle (r 70); the
 * orbit (r 40 plus the ball) stays inside that circle.
 *
 * Shots: `shot('magnet', '', ball)` at the start of each pass. Event `magnet`.
 */
import Matter from 'matter-js';
import { SPECIAL } from '../config';
import type { Feature } from '../features';
import { CATEGORY, type SpecialSpec } from '../table';
import type { Ball, World } from '../world';
import { affected, affectedBalls, inPlay, specialSpec } from './common';

const { Body } = Matter;

type Spec = Extract<SpecialSpec, { kind: 'magnet' }>;

export const MAGNET = {
  /** A pass never lasts longer than this. */
  maxHoldMs: 1300,
  /** A ball let go is not caught again for this long. */
  cooldownMs: 2000,
  /** Orbit speed range, px per 1/60 s (the ball keeps its own speed within it). */
  minSpeed: 6,
  maxSpeed: 10,
  /**
   * Once it has turned this far (radians) the ball is let go as soon as its path round the star
   * points up the table (`upward`: the y part of its direction below this). With these two numbers
   * that moment always comes before the full turn, whatever way the ball came in: the arc where it
   * points up (π − 2·asin 0.3 ≈ 2.53 rad) is too long to fit in the 2π − 0.75π it may still turn.
   */
  minTurn: 0.75 * Math.PI,
  upward: -0.3,
  /** Speed of the fling at the end of a pass. */
  fling: 9,
  /** Per substep, how far the ball's velocity turns towards the orbit's (0..1). */
  grip: 0.25,
  /** Px per 1/60 s of inward or outward speed per px off the orbit radius, and its cap. */
  radialGain: 0.25,
  radialMax: 4,
  /** A flipped ball moving within this cosine of straight at the open final star is left alone. */
  starAim: 0.8,
} as const;

export interface Pass {
  ball: Ball;
  since: number;
  /** Angle turned so far, radians. */
  swept: number;
  /** Angle of the ball round the star at the last substep. */
  angle: number;
  /** +1 = clockwise on screen (y down), -1 = anticlockwise. */
  turn: 1 | -1;
}

export interface MagnetState {
  spec: Spec;
  pass: Pass | null;
  /** Ball -> time until which the magnet leaves it alone. */
  cool: WeakMap<Ball, number>;
  /** Passes on this table. */
  passes: number;
  /** When the last pass started and ended (for the glow), or null. */
  lastStart: number | null;
  lastEnd: number | null;
}

const states = new WeakMap<World, MagnetState>();

/** Nova's star magnet, or null on any other table. */
export function magnetOf(world: World): MagnetState | null {
  return states.get(world) ?? null;
}

function build(world: World): void {
  const spec = specialSpec(world, 'magnet');
  if (spec) states.set(world, { spec, pass: null, cool: new WeakMap(), passes: 0, lastStart: null, lastEnd: null });
  else states.delete(world);
}

/** A flipped ball moving towards the open final star: the magnet must not take it. */
export function headingForStar(world: World, ball: Ball): boolean {
  const star = world.finalTarget;
  if (!star || !ball.flipped) return false;
  const v = Body.getVelocity(ball.body);
  const speed = Math.hypot(v.x, v.y);
  if (speed < 1) return false;
  const dx = star.position.x - ball.body.position.x;
  const dy = star.position.y - ball.body.position.y;
  const d = Math.hypot(dx, dy) || 1;
  return (dx * v.x + dy * v.y) / (d * speed) > MAGNET.starAim;
}

function endPass(world: World, state: MagnetState, fling: boolean): void {
  const pass = state.pass;
  if (!pass) return;
  state.pass = null;
  state.lastEnd = world.time;
  state.cool.set(pass.ball, world.time + MAGNET.cooldownMs);
  if (!fling || !affected(world, pass.ball)) return;
  const { x, y } = pass.ball.body.position;
  const dx = x - state.spec.at.x;
  const dy = y - state.spec.at.y;
  const d = Math.hypot(dx, dy) || 1;
  // Along the orbit, the way it was turning.
  Body.setVelocity(pass.ball.body, { x: (-dy / d) * pass.turn * MAGNET.fling, y: (dx / d) * pass.turn * MAGNET.fling });
}

function startPass(world: World, state: MagnetState, ball: Ball): void {
  const { x, y } = ball.body.position;
  const dx = x - state.spec.at.x;
  const dy = y - state.spec.at.y;
  const v = Body.getVelocity(ball.body);
  state.pass = { ball, since: world.time, swept: 0, angle: Math.atan2(dy, dx), turn: dx * v.y - dy * v.x < 0 ? -1 : 1 };
  state.passes += 1;
  state.lastStart = world.time;
  world.scorePoints(SPECIAL.magnet, 'ball', 'magnet');
  world.emit('magnet');
  world.shot('magnet', '', ball);
}

/** Steers the orbiting ball for one substep; ends the pass when it is due. */
function steer(world: World, state: MagnetState, pass: Pass): void {
  const { at, orbit, r } = state.spec;
  const { x, y } = pass.ball.body.position;
  const dx = x - at.x;
  const dy = y - at.y;
  const d = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  let delta = angle - pass.angle;
  if (delta > Math.PI) delta -= 2 * Math.PI;
  if (delta < -Math.PI) delta += 2 * Math.PI;
  pass.angle = angle;
  pass.swept += Math.abs(delta);
  // The tangent the way it turns (screen y points down).
  const tx = (-dy / d) * pass.turn;
  const ty = (dx / d) * pass.turn;
  const heldMs = world.time - pass.since;
  const goingUp = ty < MAGNET.upward;
  if (pass.swept >= 2 * Math.PI || heldMs >= MAGNET.maxHoldMs || (pass.swept >= MAGNET.minTurn && goingUp)) {
    endPass(world, state, true);
    return;
  }
  // Knocked well out of the field (a bumper, another ball): let it go as it is.
  if (d > r + 20) {
    endPass(world, state, false);
    return;
  }
  const v = Body.getVelocity(pass.ball.body);
  const speed = Math.max(MAGNET.minSpeed, Math.min(MAGNET.maxSpeed, Math.hypot(v.x, v.y)));
  const radial = Math.max(-MAGNET.radialMax, Math.min(MAGNET.radialMax, (orbit - d) * MAGNET.radialGain));
  const want = { x: tx * speed + (dx / d) * radial, y: ty * speed + (dy / d) * radial };
  Body.setVelocity(pass.ball.body, { x: v.x + (want.x - v.x) * MAGNET.grip, y: v.y + (want.y - v.y) * MAGNET.grip });
}

function substep(world: World): void {
  const state = states.get(world);
  if (!state) return;
  const pass = state.pass;
  if (pass) {
    if (!inPlay(world) || !affected(world, pass.ball)) endPass(world, state, false);
    else steer(world, state, pass);
    return;
  }
  if (!inPlay(world)) return;
  const { at, r } = state.spec;
  for (const ball of affectedBalls(world)) {
    if ((state.cool.get(ball) ?? 0) > world.time) continue;
    const { x, y } = ball.body.position;
    if (Math.hypot(x - at.x, y - at.y) >= r || headingForStar(world, ball)) continue;
    startPass(world, state, ball);
    return;
  }
}

/** `?special=now`: the first ball is served into the magnet's field (a dev serve). */
export function magnetNow(world: World): void {
  const state = states.get(world);
  const ball = world.balls[0];
  if (!state || !ball) return;
  Body.setPosition(ball.body, { x: state.spec.at.x - state.spec.orbit, y: state.spec.at.y + 50 });
  Body.setVelocity(ball.body, { x: 0, y: -8 });
  ball.body.collisionFilter.mask! |= CATEGORY.GATE;
  if (world.game.status === 'ready') world.game.status = 'playing';
}

export const magnet: Feature = { onBuildLevel: build, onSubstep: substep };
