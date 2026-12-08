/** Helpers for the specials' tests (issue 3b): a world on a table, balls placed and stepped. Not used by the game. */
import Matter from 'matter-js';
import { PHYSICS, TABLE } from '../config';
import { scoreMultiplier } from '../scoring';
import { CATEGORY, type Point } from '../table';
import { NO_CONTROLS, World, type Ball, type Controls, type GameEvent } from '../world';

const { Body } = Matter;

export const FRAME_MS = PHYSICS.stepMs;

/** A world playing on `level` (0-based) with its ball still on the plunger. */
export function tableWorld(level: number): World {
  const world = new World();
  world.jumpToLevel(level);
  world.game.status = 'playing';
  return world;
}

/** Steps `frames` frames; returns the events. `each` runs after every frame (return true to stop). */
export function run(world: World, frames: number, controls: Partial<Controls> = {}, each?: () => boolean | void): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    world.step({ ...NO_CONTROLS, ...controls });
    events.push(...world.takeEvents());
    if (each?.()) break;
  }
  return events;
}

/** Puts `ball` at `at` with velocity `v`, in the playfield (the gate closed behind it). */
export function place(ball: Ball, at: Point, v: Point = { x: 0, y: 0 }): void {
  Body.setPosition(ball.body, at);
  Body.setVelocity(ball.body, v);
  if (at.x < TABLE.laneWallX) ball.body.collisionFilter.mask! |= CATEGORY.GATE;
}

/** Points of a `base` award right now, every multiplier included. */
export const worth = (world: World, base: number) => base * scoreMultiplier(world.game, world.multipliers);

/** Gravity off (to hold a ball still where it is put); returns a function that puts it back. */
export function noGravity(world: World): () => void {
  const g = world.engine.gravity.y;
  world.engine.gravity.y = 0;
  return () => {
    world.engine.gravity.y = g;
  };
}

/** In an outlane: outside an inlane guide, below its top (as in `src/layouts.test.ts`). */
export const inOutlane = (x: number, y: number) => y > 670 && (x < 56 || (x > 2 * TABLE.centerX - 56 && x < TABLE.laneWallX));

/** Fires the magic sparkle straight up from its spawn point (the meter filled first). */
export function fireSparkle(world: World): void {
  world.charge.value = world.charge.threshold;
  world.step({ ...NO_CONTROLS, space: true, spacePressed: true });
  world.step(NO_CONTROLS);
}

export { Body };
