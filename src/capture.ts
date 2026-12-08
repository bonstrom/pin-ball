/**
 * Hold-and-release of a ball (issue 1b's saucer; issue 3b's balloon uses it too). A captured ball
 * has `state: 'captured'`: the core keeps drawing it, but does not drain it, pull it to the door or
 * launch it. It stays a normal dynamic body; `holdCaptures` pins it to `at` every substep.
 *
 *   capture(world, ball, saucerCentre, 900, (b) => Body.setVelocity(b.body, kick));
 *
 * `holdCaptures(world)` must run once per physics substep: the `toys` feature does that in its
 * `onSubstep`, so any world built with `FEATURES` drives every capture, whoever made it.
 */
import Matter from 'matter-js';
import type { Point } from './table';
import type { Ball, World } from './world';

const { Body } = Matter;

/** How far the ball moves towards `at` per substep (0..1): it settles in about 3 frames. */
const SETTLE = 0.2;

export interface Capture {
  ball: Ball;
  /** Where the ball is held. Read every substep, so the caller may move it (a rising balloon). */
  at: Point;
  /** `world.time` at which the ball is released. */
  until: number;
  /** Called once when the hold ends, with the ball live again and still at `at`: set its velocity here. */
  release: (ball: Ball) => void;
}

const captures = new WeakMap<World, Capture[]>();

/** The holds running in `world` (read-only use: drawing, tests). */
export function capturesOf(world: World): readonly Capture[] {
  return captures.get(world) ?? [];
}

/**
 * Holds `ball` at `at` for `holdMs` of game time, then makes it live again and calls `release`.
 * A running ball saver is extended by the hold time. Returns false (and does nothing) if the ball
 * is not live, e.g. already held.
 */
export function capture(world: World, ball: Ball, at: Point, holdMs: number, release: (ball: Ball) => void): boolean {
  if (ball.state !== 'live' || !world.balls.includes(ball)) return false;
  ball.state = 'captured';
  Body.setVelocity(ball.body, { x: 0, y: 0 });
  if (world.ballSaveActive) world.ballSaveUntil += holdMs;
  const list = captures.get(world) ?? [];
  list.push({ ball, at, until: world.time + holdMs, release });
  captures.set(world, list);
  return true;
}

/**
 * Once per substep: pins every held ball to its point and releases those whose time is up. A hold
 * whose ball has left play (removed, parked by the door or game over) is dropped without a release.
 */
export function holdCaptures(world: World): void {
  const list = captures.get(world);
  if (!list || list.length === 0) return;
  // A `release` that captures again adds to `keep`.
  const keep: Capture[] = [];
  captures.set(world, keep);
  for (const c of list) {
    if (c.ball.state !== 'captured' || !world.balls.includes(c.ball)) continue;
    const { body } = c.ball;
    if (world.time >= c.until) {
      Body.setPosition(body, c.at);
      c.ball.state = 'live';
      Body.setVelocity(body, { x: 0, y: 0 });
      c.release(c.ball);
      continue;
    }
    const p = body.position;
    Body.setPosition(body, { x: p.x + (c.at.x - p.x) * SETTLE, y: p.y + (c.at.y - p.y) * SETTLE });
    Body.setVelocity(body, { x: 0, y: 0 });
    keep.push(c);
  }
}

/** Forgets every hold (the table was rebuilt: the balls are new). */
export function clearCaptures(world: World): void {
  captures.delete(world);
}
