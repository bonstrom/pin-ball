/** Crystal's prism (issue 3b), in the real world. */
import { describe, expect, it } from 'vitest';
import { POINTS, SPECIAL } from '../config';
import { LAYOUTS, SPECIAL_ZONES } from '../layouts';
import { LEVELS } from '../levels';
import { startMultiball } from '../multiball';
import { PRISM, prismLeftMs, prismNow, prismOf } from './prism';
import { Body, FRAME_MS, fireSparkle, noGravity, place, run, tableWorld, worth } from './testing';

const frames = (ms: number) => Math.ceil(ms / FRAME_MS);

/** A Crystal world with the ball held still away from the prism (gravity off). */
function crystal() {
  const world = tableWorld(3);
  noGravity(world);
  place(world.balls[0]!, { x: 300, y: 600 });
  return world;
}

function rollOver(world: ReturnType<typeof crystal>) {
  place(world.balls[0]!, prismOf(world)!.spec.at);
  const events = run(world, 1);
  place(world.balls[0]!, { x: 300, y: 600 });
  return events;
}

describe('prism (Crystal)', () => {
  it('only Crystal has it, inside the reserved zone', () => {
    const { at, r } = prismOf(crystal())!.spec;
    const zone = SPECIAL_ZONES[3]!.rects[0]!;
    expect(at.x - r).toBeGreaterThanOrEqual(zone.x);
    expect(at.x + r).toBeLessThanOrEqual(zone.x + zone.w);
    expect(at.y - r).toBeGreaterThanOrEqual(zone.y);
    expect(at.y + r).toBeLessThanOrEqual(zone.y + zone.h);
    for (let level = 0; level < LAYOUTS.length; level++) if (level !== 3) expect(prismOf(tableWorld(level))).toBeNull();
  });

  it('rolling over it lights double points for 10 s, then it rests 20 s, then it can be lit again', () => {
    const world = crystal();
    const before = world.game.score;
    const events = rollOver(world);
    expect(events).toContain('prism');
    expect(world.shots.prism).toEqual({ '': 1 });
    expect(world.game.score - before).toBe(SPECIAL.prism * LEVELS[3]!.multiplier);
    expect(world.multipliers.get('prism')).toBe(2);
    expect(prismLeftMs(world)).toBeGreaterThan(PRISM.litMs - 100);
    // A bumper is now worth double.
    const s0 = world.game.score;
    world.score('bumper');
    expect(world.game.score - s0).toBe(POINTS.bumper * LEVELS[3]!.multiplier * 2);
    run(world, frames(PRISM.litMs) + 1);
    expect(world.multipliers.has('prism')).toBe(false);
    expect(prismOf(world)!.phase).toBe('resting');
    expect(prismLeftMs(world)).toBe(0);
    rollOver(world);
    expect(world.shots.prism).toEqual({ '': 1 });
    run(world, frames(PRISM.cooldownMs) + 1);
    expect(prismOf(world)!.phase).toBe('ready');
    rollOver(world);
    expect(world.shots.prism).toEqual({ '': 2 });
    expect(world.multipliers.get('prism')).toBe(2);
  });

  it('stacks with multiball to ×4', () => {
    const world = tableWorld(3);
    run(world, 30);
    run(world, 60, { down: true });
    run(world, 1);
    expect(startMultiball(world)).toBe(true);
    prismNow(world);
    const s0 = world.game.score;
    world.score('bumper');
    expect(world.game.score - s0).toBe(POINTS.bumper * LEVELS[3]!.multiplier * 4);
    expect(worth(world, 1)).toBe(LEVELS[3]!.multiplier * 4);
  });

  it('the magic sparkle lights it; a ball on a rail does not', () => {
    const world = crystal();
    const ball = world.balls[0]!;
    ball.layer = 'upper';
    rollOver(world);
    expect(prismOf(world)!.phase).toBe('ready');
    ball.layer = 'lower';
    fireSparkle(world);
    const b = world.bullets[0]!.body;
    Body.setPosition(b, prismOf(world)!.spec.at);
    Body.setVelocity(b, { x: 0, y: 0 });
    run(world, 1);
    expect(prismOf(world)!.phase).toBe('lit');
    expect(world.shots.prism).toEqual({ '': 1 });
  });

  it('a level change puts it out, and it is never lit in a transition', () => {
    const world = crystal();
    rollOver(world);
    world.jumpToLevel(3);
    expect(world.multipliers.has('prism')).toBe(false);
    expect(prismOf(world)!.phase).toBe('ready');
    world.transition = { toLevel: 4, untilMs: world.time + 1e6 };
    rollOver(world);
    expect(prismOf(world)!.phase).toBe('ready');
  });

  it('the ball rolls over it undeflected', () => {
    const world = crystal();
    const ball = world.balls[0]!;
    const { at } = prismOf(world)!.spec;
    place(ball, { x: at.x - 30, y: at.y }, { x: 6, y: 0 });
    run(world, 10);
    expect(Body.getVelocity(ball.body).x).toBeCloseTo(6, 0);
    expect(world.shots.prism).toEqual({ '': 1 });
  });
});
