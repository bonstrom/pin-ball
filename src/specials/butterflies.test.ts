/** Buttercup's butterflies (issue 3b), in the real world. */
import { describe, expect, it } from 'vitest';
import { SPECIAL } from '../config';
import { LAYOUTS, SPECIAL_ZONES } from '../layouts';
import { BUTTERFLY, butterfliesOf, butterflyPosition, butterfliesNow, butterflyView } from './butterflies';
import { Body, fireSparkle, noGravity, place, run, tableWorld, worth } from './testing';

const spec = LAYOUTS[0]!.special as Extract<NonNullable<(typeof LAYOUTS)[0]['special']>, { kind: 'butterflies' }>;

/** A Buttercup world with the ball parked in the open middle, out of every butterfly's way, gravity off. */
function buttercup() {
  const world = tableWorld(0);
  noGravity(world);
  place(world.balls[0]!, { x: 300, y: 600 });
  return world;
}

/** Puts the ball on butterfly `index` where it will be during the next substep. */
function onFly(world: ReturnType<typeof buttercup>, index: number) {
  place(world.balls[0]!, butterflyPosition(spec, index, world.time + 2));
}

describe('butterflies (Buttercup)', () => {
  it('fly on slow curves that stay inside the reserved zone', () => {
    const zone = SPECIAL_ZONES[0]!.rects[0]!;
    for (let index = 0; index < spec.count; index++) {
      let last = butterflyPosition(spec, index, 0);
      for (let t = 0; t < 60000; t += 50) {
        const p = butterflyPosition(spec, index, t);
        expect(p.x).toBeGreaterThanOrEqual(zone.x + BUTTERFLY.margin - 0.01);
        expect(p.x).toBeLessThanOrEqual(zone.x + zone.w - BUTTERFLY.margin + 0.01);
        expect(p.y).toBeGreaterThanOrEqual(zone.y + BUTTERFLY.margin - 0.01);
        expect(p.y).toBeLessThanOrEqual(zone.y + zone.h - BUTTERFLY.margin + 0.01);
        // Slow: under 2 px per frame (50 ms = 3 frames).
        expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(6);
        last = p;
      }
    }
  });

  it('only Buttercup has them, three of them', () => {
    expect(butterfliesOf(buttercup())!.flies).toHaveLength(3);
    for (let level = 1; level < LAYOUTS.length; level++) expect(butterfliesOf(tableWorld(level))).toBeNull();
  });

  it('a ball passing through one catches it: 400 points × multipliers, an event and a shot; the ball is not slowed', () => {
    const world = buttercup();
    world.game.levelScore = 0;
    const before = world.game.score;
    onFly(world, 1);
    Body.setVelocity(world.balls[0]!.body, { x: 0, y: 0 });
    const events = run(world, 1);
    expect(events).toContain('butterfly');
    expect(world.game.score - before).toBe(worth(world, SPECIAL.butterfly));
    expect(world.shots.butterfly).toEqual({ '1': 1 });
    expect(butterfliesOf(world)!.flies[1]!.backAt).toBeGreaterThan(world.time);
    // A sensor: the ball keeps its (zero) velocity.
    expect(Math.hypot(world.balls[0]!.body.velocity.x, world.balls[0]!.body.velocity.y)).toBeLessThan(0.01);
  });

  it('a caught butterfly is away for 5 s, then flutters in from the side and can be caught again', () => {
    const world = buttercup();
    onFly(world, 0);
    run(world, 1);
    const fly = butterfliesOf(world)!.flies[0]!;
    const state = butterfliesOf(world)!;
    // While away, the ball on its curve catches nothing.
    for (let i = 0; i < 280; i++) {
      onFly(world, 0);
      run(world, 1);
    }
    expect(world.shots.butterfly!['0']).toBe(1);
    expect(butterflyView(world, state, fly).k).toBe(0);
    // Back after 5 s; fluttering in (from outside the area) for BUTTERFLY.arriveMs.
    place(world.balls[0]!, { x: 300, y: 600 });
    run(world, Math.ceil((BUTTERFLY.backMs - 280 * 16.67) / 16.67) + 5);
    const view = butterflyView(world, state, fly);
    expect(view.k).toBeGreaterThan(0);
    expect(view.k).toBeLessThan(1);
    run(world, Math.ceil(BUTTERFLY.arriveMs / 16.67) + 2);
    onFly(world, 0);
    run(world, 1);
    expect(world.shots.butterfly!['0']).toBe(2);
  });

  it('the magic sparkle catches one too; a ball on a rail or held in a saucer does not', () => {
    const world = buttercup();
    fireSparkle(world);
    const bullet = world.bullets[0]!;
    Body.setPosition(bullet.body, butterflyPosition(spec, 2, world.time + 2));
    Body.setVelocity(bullet.body, { x: 0, y: 0 });
    run(world, 1);
    expect(world.shots.butterfly).toEqual({ '2': 1 });

    const ball = world.balls[0]!;
    ball.layer = 'upper';
    onFly(world, 0);
    run(world, 1);
    ball.layer = 'lower';
    ball.state = 'captured';
    onFly(world, 0);
    run(world, 1);
    expect(world.shots.butterfly).toEqual({ '2': 1 });
  });

  it('?special=now brings every butterfly back at once', () => {
    const world = buttercup();
    onFly(world, 0);
    run(world, 1);
    place(world.balls[0]!, { x: 300, y: 600 });
    butterfliesNow(world);
    run(world, Math.ceil(BUTTERFLY.arriveMs / 16.67) + 2);
    onFly(world, 0);
    run(world, 1);
    expect(world.shots.butterfly!['0']).toBe(2);
  });

  it('nothing is caught during a level transition', () => {
    const world = buttercup();
    world.transition = { toLevel: 1, untilMs: world.time + 1e6 };
    onFly(world, 0);
    run(world, 1);
    expect(world.shots.butterfly).toBeUndefined();
  });
});
