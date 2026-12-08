/** Cider's falling apple (issue 3b), in the real world. */
import { describe, expect, it } from 'vitest';
import { PHYSICS, SPECIAL } from '../config';
import { LAYOUTS, SPECIAL_ZONES } from '../layouts';
import { APPLE, appleOf, dropApple } from './apple';
import { Body, fireSparkle, noGravity, place, run, tableWorld, worth } from './testing';

/** A Cider world with the ball held still out of the fall line (gravity off). */
function cider() {
  const world = tableWorld(1);
  noGravity(world);
  place(world.balls[0]!, { x: 400, y: 600 });
  return world;
}

/** `n` ball hits on tree bumper `index`, reported the way the core reports them. */
function hitTree(world: ReturnType<typeof cider>, n: number, index = 0) {
  for (let i = 0; i < n; i++) world.shot('bumper', String(index), world.balls[0]!);
}

describe('falling apple (Cider)', () => {
  it('only Cider has it; the fall line lies inside the reserved zone', () => {
    const spec = appleOf(cider())!.spec;
    const zone = SPECIAL_ZONES[1]!.rects[0]!;
    expect(spec.x0 - APPLE.r).toBeGreaterThanOrEqual(zone.x);
    expect(spec.x1 + APPLE.r).toBeLessThanOrEqual(zone.x + zone.w);
    expect(spec.toY).toBeLessThanOrEqual(zone.y + zone.h);
    // The tree is the three bumpers on the upper left.
    expect(spec.tree.map((i) => LAYOUTS[1]!.bumpers[i]!.x < 240)).toEqual([true, true, true]);
    for (let level = 0; level < LAYOUTS.length; level++) if (level !== 1) expect(appleOf(tableWorld(level))).toBeNull();
  });

  it('every 8th ball hit on the tree drops one; the right bumper and the sparkle do not count', () => {
    const world = cider();
    hitTree(world, 7, 1);
    world.shot('bumper', '3', world.balls[0]!);
    world.shot('bumper', '0', null);
    expect(appleOf(world)!.apple).toBeNull();
    expect(appleOf(world)!.hits).toBe(7);
    hitTree(world, 1, 2);
    expect(appleOf(world)!.apple).not.toBeNull();
    expect(world.takeEvents()).toContain('appleDrop');
    expect(world.shots.appleDrop).toEqual({ '': 1 });
  });

  it('a real ball hit on a tree bumper counts', () => {
    const world = cider();
    const bumper = LAYOUTS[1]!.bumpers[0]!;
    place(world.balls[0]!, { x: bumper.x + bumper.r + 14, y: bumper.y }, { x: -6, y: 0 });
    run(world, 10);
    const tree = ['0', '1', '2'].reduce((n, id) => n + (world.shots.bumper?.[id] ?? 0), 0);
    expect(tree).toBeGreaterThan(0);
    expect(appleOf(world)!.hits).toBe(tree);
  });

  it('falls straight down at a steady, slow speed and fades at the bottom if missed', () => {
    const world = cider();
    dropApple(world, 190);
    const apple = appleOf(world)!.apple!;
    const { fromY, toY } = appleOf(world)!.spec;
    const ys: number[] = [apple.y];
    for (let i = 0; i < 30; i++) {
      run(world, 1);
      ys.push(apple.y);
    }
    for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeCloseTo(APPLE.speed, 5);
    expect(apple.x).toBe(190);
    const frames = Math.ceil((toY - fromY) / APPLE.speed);
    run(world, frames - 30);
    expect(apple.fadingAt).not.toBeNull();
    expect(appleOf(world)!.apple).toBe(apple);
    run(world, Math.ceil(APPLE.fadeMs / PHYSICS.stepMs) + 1);
    expect(appleOf(world)!.apple).toBeNull();
    expect(world.shots.apple).toBeUndefined();
  });

  it('one apple at a time: tree hits while one falls neither drop another nor count', () => {
    const world = cider();
    dropApple(world, 190);
    const first = appleOf(world)!.apple;
    hitTree(world, 20);
    expect(appleOf(world)!.apple).toBe(first);
    expect(appleOf(world)!.hits).toBe(0);
    expect(dropApple(world, 200)).toBe(false);
  });

  it('the ball touching it scores 1500 × multipliers once, and is not deflected', () => {
    const world = cider();
    dropApple(world, 200);
    run(world, 60);
    const apple = appleOf(world)!.apple!;
    const before = world.game.score;
    place(world.balls[0]!, { x: apple.x + 5, y: apple.y + APPLE.speed * 2 }, { x: 0, y: 0 });
    const events = run(world, 2);
    expect(events).toContain('appleCatch');
    expect(world.game.score - before).toBe(worth(world, SPECIAL.apple));
    expect(appleOf(world)!.apple).toBeNull();
    expect(world.shots.apple).toEqual({ '': 1 });
    expect(Math.hypot(world.balls[0]!.body.velocity.x, world.balls[0]!.body.velocity.y)).toBeLessThan(0.01);
  });

  it('the sparkle, a ball on a rail and a held ball pass through it', () => {
    const world = cider();
    dropApple(world, 200);
    fireSparkle(world);
    const ball = world.balls[0]!;
    for (const setup of [
      () => {
        const b = world.bullets[0]!.body;
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setPosition(b, { x: appleOf(world)!.apple!.x, y: appleOf(world)!.apple!.y });
      },
      () => {
        ball.layer = 'upper';
        place(ball, { x: appleOf(world)!.apple!.x, y: appleOf(world)!.apple!.y });
      },
      () => {
        ball.layer = 'lower';
        ball.state = 'captured';
        place(ball, { x: appleOf(world)!.apple!.x, y: appleOf(world)!.apple!.y });
      },
    ]) {
      setup();
      run(world, 1);
      expect(appleOf(world)!.apple).not.toBeNull();
    }
    expect(world.shots.apple).toBeUndefined();
  });

  it('?special=now drops one at once; a level change clears it', () => {
    const world = cider();
    expect(dropApple(world)).toBe(true);
    world.jumpToLevel(1);
    expect(appleOf(world)!.apple).toBeNull();
    expect(appleOf(world)!.hits).toBe(0);
  });
});
