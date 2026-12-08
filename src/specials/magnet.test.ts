/** Nova's star magnet (issue 3b), in the real world. */
import { describe, expect, it } from 'vitest';
import { SPECIAL } from '../config';
import { LAYOUTS, SPECIAL_ZONES } from '../layouts';
import { CATEGORY } from '../table';
import { MAGNET, magnetNow, magnetOf } from './magnet';
import { Body, FRAME_MS, fireSparkle, noGravity, place, run, tableWorld, worth } from './testing';

const frames = (ms: number) => Math.ceil(ms / FRAME_MS);

function nova() {
  return tableWorld(5);
}

/** Sends the first ball into the field from angle `a` (radians) at `speed`, aimed `skew` off the centre. */
function enter(world: ReturnType<typeof nova>, a: number, speed: number, skew: number) {
  const { at, r } = magnetOf(world)!.spec;
  const from = { x: at.x + Math.cos(a) * (r + 2), y: at.y + Math.sin(a) * (r + 2) };
  const d = a + Math.PI + skew;
  place(world.balls[0]!, from, { x: Math.cos(d) * speed, y: Math.sin(d) * speed });
}

describe('star magnet (Nova)', () => {
  it('only Nova has it; the star and the orbit lie inside the reserved circle', () => {
    const { at, r, orbit } = magnetOf(nova())!.spec;
    const zone = SPECIAL_ZONES[5]!.circles[0]!;
    expect(at).toEqual({ x: zone.x, y: zone.y });
    expect(r).toBeLessThanOrEqual(zone.r);
    expect(orbit + 11).toBeLessThan(zone.r);
    for (let level = 0; level < 5; level++) expect(magnetOf(tableWorld(level))).toBeNull();
  });

  it('a ball entering is swung round the star and scores 300 × multipliers per pass', () => {
    const world = nova();
    const before = world.game.score;
    enter(world, Math.PI / 2, 8, 0.5);
    const events = run(world, 6, {}, () => magnetOf(world)!.pass !== null);
    expect(events).toContain('magnet');
    expect(world.shots.magnet).toEqual({ '': 1 });
    expect(world.game.score - before).toBe(worth(world, SPECIAL.magnet));
    const { at, orbit } = magnetOf(world)!.spec;
    const ball = world.balls[0]!;
    let turned = 0;
    run(world, 120, {}, () => {
      const pass = magnetOf(world)!.pass;
      if (!pass) return true;
      turned = pass.swept;
      const d = Math.hypot(ball.body.position.x - at.x, ball.body.position.y - at.y);
      if (world.time - pass.since > 250) {
        expect(d).toBeGreaterThan(orbit - 10);
        expect(d).toBeLessThan(orbit + 12);
      }
    });
    expect(turned).toBeGreaterThan(MAGNET.minTurn - 0.3);
    expect(turned).toBeLessThanOrEqual(2 * Math.PI + 0.3);
  });

  it('always lets go within 1.5 s, after at most one turn, flinging the ball up the table', () => {
    let passes = 0;
    let longest = 0;
    for (let a = 0; a < 2 * Math.PI - 0.01; a += Math.PI / 8)
      for (const speed of [2, 6, 12, 20, 28])
        for (const skew of [-0.6, -0.2, 0.2, 0.6]) {
          const world = nova();
          enter(world, a, speed, skew);
          const ball = world.balls[0]!;
          run(world, 6, {}, () => magnetOf(world)!.pass !== null);
          const pass = magnetOf(world)!.pass;
          if (!pass) continue;
          passes++;
          let held = 0;
          run(world, 200, {}, () => {
            if (!magnetOf(world)!.pass) return true;
            held++;
            expect(magnetOf(world)!.pass!.swept).toBeLessThanOrEqual(2 * Math.PI + 0.2);
          });
          longest = Math.max(longest, held * FRAME_MS);
          expect(magnetOf(world)!.pass, `a ${a.toFixed(2)} speed ${speed} skew ${skew}`).toBeNull();
          expect(held * FRAME_MS).toBeLessThanOrEqual(1500);
          // Flung upwards (or knocked out by a bumper first, which also lets it go).
          const v = Body.getVelocity(ball.body);
          if (magnetOf(world)!.lastEnd !== null && Math.hypot(v.x, v.y) > MAGNET.fling - 1)
            expect(v.y, `a ${a.toFixed(2)} speed ${speed} skew ${skew}`).toBeLessThan(0);
        }
    expect(passes).toBeGreaterThan(100);
    expect(longest).toBeLessThanOrEqual(MAGNET.maxHoldMs + FRAME_MS);
  });

  it('leaves a ball it let go alone for 2 s', () => {
    const world = nova();
    noGravity(world);
    enter(world, Math.PI / 2, 8, 0.5);
    run(world, 120, {}, () => magnetOf(world)!.lastEnd !== null);
    const ball = world.balls[0]!;
    const { at } = magnetOf(world)!.spec;
    place(ball, { x: at.x - 30, y: at.y }, { x: 0, y: 0 });
    run(world, frames(MAGNET.cooldownMs) - 40);
    expect(world.shots.magnet).toEqual({ '': 1 });
    run(world, 45);
    expect(world.shots.magnet).toEqual({ '': 2 });
  });

  it('holds one ball at a time: a second ball in the field passes through untouched', () => {
    const world = nova();
    noGravity(world);
    enter(world, Math.PI / 2, 8, 0.5);
    run(world, 3);
    const first = world.balls[0]!;
    expect(magnetOf(world)!.pass!.ball).toBe(first);
    const { at } = magnetOf(world)!.spec;
    const second = world.addBall({ x: at.x - 60, y: at.y - 5 }, { x: 4, y: 0 });
    second.body.collisionFilter.mask! |= CATEGORY.GATE;
    const vs: number[] = [];
    run(world, 60, {}, () => {
      const pass = magnetOf(world)!.pass;
      if (pass?.ball !== first) return true;
      if (Math.hypot(second.body.position.x - at.x, second.body.position.y - at.y) < magnetOf(world)!.spec.r)
        vs.push(Body.getVelocity(second.body).y);
    });
    expect(vs.length).toBeGreaterThan(3);
    // No gravity, and the magnet does not steer it: it keeps going straight (unless it met the first ball).
    if (Math.hypot(second.body.position.x - first.body.position.x, second.body.position.y - first.body.position.y) > 30)
      for (const vy of vs) expect(Math.abs(vy)).toBeLessThan(0.01);
  });

  it('leaves alone a flipped ball heading for the open final star, but not an unflipped one', () => {
    for (const flipped of [true, false]) {
      const world = nova();
      world.forceDoorOpen();
      expect(world.finalTarget).not.toBeNull();
      const ball = world.balls[0]!;
      ball.flipped = flipped;
      const { at, r } = magnetOf(world)!.spec;
      place(ball, { x: at.x, y: at.y + r + 2 }, { x: 0, y: -12 });
      run(world, 8);
      expect(world.shots.magnet === undefined, `flipped ${flipped}`).toBe(flipped);
    }
  });

  it('skips balls on a rail, held balls and the sparkle', () => {
    const world = nova();
    noGravity(world);
    const ball = world.balls[0]!;
    const { at } = magnetOf(world)!.spec;
    ball.layer = 'upper';
    place(ball, { x: at.x - 40, y: at.y });
    run(world, 3);
    ball.layer = 'lower';
    ball.state = 'captured';
    run(world, 3);
    ball.state = 'live';
    place(ball, { x: 300, y: 700 });
    fireSparkle(world);
    const b = world.bullets[0]!.body;
    Body.setPosition(b, { x: at.x - 40, y: at.y });
    Body.setVelocity(b, { x: 0, y: -5 });
    run(world, 3);
    expect(Body.getVelocity(b).y).toBeCloseTo(-5, 3);
    expect(world.shots.magnet).toBeUndefined();
  });

  it('lets go when the level changes or a transition starts, and ?special=now serves into it', () => {
    const world = nova();
    magnetNow(world);
    run(world, 2);
    expect(magnetOf(world)!.pass).not.toBeNull();
    world.transition = { toLevel: 5, untilMs: world.time + 1e6 };
    run(world, 1);
    expect(magnetOf(world)!.pass).toBeNull();
    world.transition = null;
    world.jumpToLevel(5);
    expect(magnetOf(world)!.pass).toBeNull();
    expect(LAYOUTS[5]!.special?.kind).toBe('magnet');
  });
});
