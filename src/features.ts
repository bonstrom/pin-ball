/**
 * Feature modules: the seam through which later issues add game rules and table elements without
 * editing `src/world.ts`. A feature is a plain object; every member is optional. Register one by
 * adding it to `FEATURES` in `src/features/index.ts` (one import, one line).
 *
 *   export const toys: Feature = { onBuildLevel: buildToys, onSubstep: moveMovers, hits: { saucer: catchBall } };
 *   // src/features/index.ts:  export const FEATURES: Feature[] = [toys];
 *
 * Hooks run in the order the features are listed. Every hook gets the `World`; what a feature may
 * call on it is documented on the public members of `World` (see "Feature API" there).
 */
import type Matter from 'matter-js';
import type { Ball, BallEndReason, World } from './world';

/** Reacts to a collision between a ball or bullet (`mover`) and a body whose label kind it handles. */
export type HitHandler = (world: World, mover: Matter.Body, other: Matter.Body) => void;

export interface Feature {
  /** The table for a level was just built (new game, level change, dev jump), before the ball is served. */
  onBuildLevel?(world: World): void;
  /** Once per frame (1/60 s of game time), after the physics substeps. Not called while paused or aiming. */
  onStep?(world: World, dtMs: number): void;
  /** Once per physics substep, before `Engine.update`: move kinematic bodies, apply forces. */
  onSubstep?(world: World, subMs: number): void;
  /**
   * Collision handlers keyed by label kind (the part of a body label before the first `:`), e.g.
   * `{ saucer: (world, mover, other) => ... }` for bodies labelled `saucer:0`. `mover` is a ball or
   * a bullet (`mover.label`). A kind may be handled only once (the world throws on a duplicate).
   */
  hits?: Record<string, HitHandler>;
  /**
   * Something was hit (`world.shot(kind, id, ball)`); `id` is `''` when the element has none.
   * `ball` is the ball that made the shot, or null when a bullet (the magic sparkle) did.
   */
  onShot?(world: World, kind: string, id: string, ball: Ball | null): void;
  /** Points were added; `points` are after all multipliers. `kind` is a `POINTS` key, or the kind given to `scorePoints`. */
  onScore?(world: World, kind: string, points: number): void;
  /** A ball was put on the plunger. `saved` = the ball saver re-served it. */
  onBallServed?(world: World, ball: Ball, saved: boolean): void;
  /**
   * A ball is leaving play for good (drain with no other ball on the table and no ball saver,
   * through the door, or into the final star). Runs before `drain()`, the level change or `win()`,
   * so points scored here count (towards the door and the high score). May call `world.holdServe`.
   */
  onBallEnd?(world: World, ball: Ball, reason: BallEndReason): void;
  /** A drained ball was removed while other balls stay in play (no ball lost). */
  onBallRemoved?(world: World, ball: Ball): void;
}
