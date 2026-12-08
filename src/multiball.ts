/**
 * Multiball (issue 1c): three balls at once and double points. `startMultiball(world)` starts one
 * (issue 3a calls it when mission 3 is done; `?multiball=1` and tests call it directly).
 *
 * How it plays:
 * - The extra balls wait on the plunger (`state: 'captured'`, so they already count as balls on the
 *   table) and are launched automatically, `MULTIBALL.launchGapMs` apart, at a fixed strong speed.
 *   They enter over the dome like a normal launch.
 * - While more than one ball is on the table a drained ball is only removed (the world's
 *   `endBall`, stage 1: no ball lost, no ball saver). For the first `MULTIBALL.graceMs` it is
 *   put back in the lane and re-launched for free; after that, multiball ends when one ball is
 *   left, and that ball plays by the normal rules.
 * - The first ball through the open door (or into the final star) ends the multiball; the world
 *   removes the other balls.
 * - Balls hit each other: every live lower-layer ball in the playfield has `CATEGORY.BALL` in its
 *   collision mask (kept up to date once per substep). Balls in the plunger lane, waiting,
 *   captured, parked and upper-layer balls do not.
 *
 * The rules that decide things are the pure functions at the top; the `multiball` feature at the
 * bottom applies them to a `World`.
 */
import Matter from 'matter-js';
import { MULTIBALL, PHYSICS, PLUNGER, TABLE } from './config';
import type { Feature } from './features';
import type { Status } from './game-state';
import { CATEGORY } from './table';
import type { Ball, BallEndReason, World } from './world';

const { Body } = Matter;

// ---------- pure rules ----------

export interface MultiballState {
  /** A multiball is running (mirrored in `world.multiballActive`). */
  active: boolean;
  /** Multiball ends when this many balls are left on the table. */
  endsWhenBalls: 1;
  /** `world.time` when the current (or last) multiball started; -Infinity before the first. */
  startedAt: number;
  /** Balls waiting on the plunger for their auto-launch, first out first. */
  waiting: Ball[];
  /** The next auto-launch happens no earlier than this `world.time`. */
  nextLaunchAt: number;
  /** Dev setting `?multiball=1`: start a multiball as soon as the first ball has been launched. */
  startAfterLaunch: boolean;
}

export function createMultiball(): MultiballState {
  return { active: false, endsWhenBalls: 1, startedAt: -Infinity, waiting: [], nextLaunchAt: 0, startAfterLaunch: false };
}

/** A multiball may start now: none running, no level transition, the game not over or won. */
export function canStart(state: MultiballState, status: Status, inTransition: boolean): boolean {
  return !state.active && !inTransition && status !== 'gameOver' && status !== 'won';
}

/** Inside the grace period: a drained ball is re-launched for free. */
export function inGrace(state: MultiballState, now: number): boolean {
  return state.active && now - state.startedAt < MULTIBALL.graceMs;
}

/**
 * What happens after a drained ball was removed and `onTable` balls (live, captured or waiting)
 * are left: put a new one in the lane (grace), end the multiball, or nothing.
 */
export function afterDrain(state: MultiballState, onTable: number, now: number): 'relaunch' | 'end' | 'continue' {
  if (!state.active) return 'continue';
  if (inGrace(state, now)) return onTable < MULTIBALL.balls ? 'relaunch' : 'continue';
  return onTable <= state.endsWhenBalls ? 'end' : 'continue';
}

// ---------- applied to a World ----------

/** One state per world (the feature object is shared by every `World`, e.g. in tests). */
const states = new WeakMap<World, MultiballState>();

/** This world's multiball state (read by the renderer and tests). */
export function multiballState(world: World): MultiballState {
  let state = states.get(world);
  if (!state) states.set(world, (state = createMultiball()));
  return state;
}

/** Where a ball rests on the plunger (as the world serves one). */
const REST = { x: TABLE.laneCenterX, y: PLUNGER.restY - PHYSICS.ballRadius - 1 } as const;

/** Balls on the table: live, captured or waiting to launch (not parked). */
const onTable = (world: World) => world.balls.filter((b) => b.state !== 'parked').length;

/**
 * Starts a multiball: double points, and balls are added on the plunger until 3 are in play; they
 * launch on their own. Returns false (and does nothing) if one is already running, during a level
 * transition or a held serve, or when the game is over or won.
 */
export function startMultiball(world: World): boolean {
  const state = multiballState(world);
  if (!canStart(state, world.game.status, world.transition !== null) || world.serveHeld) return false;
  state.active = true;
  state.startedAt = world.time;
  state.nextLaunchAt = world.time;
  world.multiballActive = true;
  world.setMultiplier('multiball', MULTIBALL.multiplier);
  world.emit('multiballStart');
  while (onTable(world) < MULTIBALL.balls) queueBall(world, state);
  return true;
}

/** Dev setting: start a multiball right after the first launch. */
export function startMultiballAfterLaunch(world: World): void {
  multiballState(world).startAfterLaunch = true;
}

/** Puts a new ball on the plunger to be launched automatically. */
function queueBall(world: World, state: MultiballState): void {
  const ball = world.addBall(REST);
  ball.state = 'captured';
  state.waiting.push(ball);
}

function endMultiball(world: World, state: MultiballState, loud: boolean): void {
  if (!state.active) return;
  state.active = false;
  world.multiballActive = false;
  world.clearMultiplier('multiball');
  if (loud) world.emit('multiballEnd');
}

/**
 * Launches the first waiting ball once its time has come. It does not wait for the lane: balls in
 * the lane pass through each other (see `updateBallCollisions`), so a player's ball resting on the
 * plunger does not hold it up.
 */
function launchWaiting(world: World, state: MultiballState): void {
  state.waiting = state.waiting.filter((b) => world.balls.includes(b) && b.state === 'captured');
  const ball = state.waiting[0];
  if (!ball || world.transition || world.time < state.nextLaunchAt) return;
  state.waiting.shift();
  ball.state = 'live';
  Body.setPosition(ball.body, REST);
  Body.setVelocity(ball.body, { x: 0, y: -MULTIBALL.launchSpeed });
  state.nextLaunchAt = world.time + MULTIBALL.launchGapMs;
  world.emit('launch');
}

/**
 * Live lower-layer balls in the playfield collide with each other. Any other ball (waiting, held,
 * on a rail, parked, or in the plunger lane) does not: two balls in the narrow lane would only
 * jam, and an auto-launch must not be blocked by the player's ball on the plunger.
 */
function updateBallCollisions(world: World): void {
  for (const ball of world.balls) {
    const filter = ball.body.collisionFilter;
    if (ball.state === 'live' && ball.layer === 'lower' && ball.body.position.x < TABLE.laneWallX) {
      filter.mask! |= CATEGORY.BALL;
    } else {
      filter.mask! &= ~CATEGORY.BALL;
    }
  }
}

export const multiball: Feature = {
  onBuildLevel(world) {
    const state = multiballState(world);
    // The world already cleared the multipliers and serves a single ball.
    state.active = false;
    state.waiting = [];
    world.multiballActive = false;
  },

  onBallServed(world) {
    // Every ball was replaced by one on the plunger.
    const state = multiballState(world);
    state.waiting = [];
    endMultiball(world, state, false);
  },

  onSubstep(world) {
    updateBallCollisions(world);
    // Waiting balls stay put on the plunger (a sparkle could otherwise nudge them).
    for (const ball of multiballState(world).waiting) {
      if (ball.state !== 'captured') continue;
      Body.setPosition(ball.body, REST);
      Body.setVelocity(ball.body, { x: 0, y: 0 });
    }
  },

  onStep(world) {
    const state = multiballState(world);
    if (state.startAfterLaunch && world.game.status === 'playing' && !world.ballOnPlunger) {
      state.startAfterLaunch = false;
      startMultiball(world);
    }
    launchWaiting(world, state);
    // Safety net for a ball taken away without a drain (another feature's removeBall).
    if (state.active && !inGrace(state, world.time) && onTable(world) <= state.endsWhenBalls) endMultiball(world, state, true);
  },

  onBallRemoved(world, ball) {
    const state = multiballState(world);
    state.waiting = state.waiting.filter((b) => b !== ball);
    const next = afterDrain(state, onTable(world), world.time);
    if (next === 'relaunch') queueBall(world, state);
    else if (next === 'end') endMultiball(world, state, true);
  },

  onBallEnd(world, _ball, reason: BallEndReason) {
    // Through the door or into the star the world removes the other balls next; after a drain
    // (only reached with a single ball left) the normal rules apply.
    const state = multiballState(world);
    state.waiting = [];
    endMultiball(world, state, reason === 'drain');
  },
};
