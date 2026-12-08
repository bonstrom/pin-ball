/**
 * Shared rules of the pony specials (issue 3b). Each special is a `Feature` in its own file in
 * this folder, switched on by the current layout's `special.kind`; `src/specials/index.ts` lists
 * them. None of them adds a physics body: every special is a sensor or a force worked out from
 * positions each substep, so nothing the ball bounces off is added to the table.
 *
 * Every special skips balls on a rail (`layer === 'upper'`) and balls that are not `live`, and does
 * nothing during a level transition, a pause, or once the game is over or won.
 */
import { PHYSICS } from '../config';
import { LAYOUTS } from '../layouts';
import type { SpecialKind, SpecialSpec } from '../table';
import type { Ball, World } from '../world';

/** The current table's special if it is of `kind`, else null. */
export function specialSpec<K extends SpecialKind>(world: World, kind: K): Extract<SpecialSpec, { kind: K }> | null {
  const special = LAYOUTS[world.game.level]?.special;
  return special?.kind === kind ? (special as Extract<SpecialSpec, { kind: K }>) : null;
}

/** The game is in play on this table: not in a transition, not paused, not over or won. */
export function inPlay(world: World): boolean {
  const { status } = world.game;
  return !world.transition && (status === 'playing' || status === 'ready');
}

/** A ball the specials act on: live, on the lower layer, still in the world. */
export function affected(world: World, ball: Ball): boolean {
  return ball.state === 'live' && ball.layer === 'lower' && world.balls.includes(ball);
}

/** The balls the specials act on right now. */
export function affectedBalls(world: World): Ball[] {
  return world.balls.filter((b) => affected(world, b));
}

/** A ball's centre is within `r` of (x, y) plus the ball's radius: it touches a round sensor of radius `r`. */
export function touches(ball: Ball, x: number, y: number, r: number): boolean {
  const { position } = ball.body;
  return Math.hypot(position.x - x, position.y - y) < r + PHYSICS.ballRadius;
}

/** A small seeded random source (Park-Miller), so tests and the bot are repeatable. Returns 0..1. */
export function seeded(seed: number): () => number {
  let s = Math.max(1, Math.floor(Math.abs(seed)) % 2147483646);
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
