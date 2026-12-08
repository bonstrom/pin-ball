/** Gale's wind (issue 3b), in the real world. */
import { describe, expect, it } from 'vitest';
import { FEATURES } from '../features/index';
import { LAYOUTS } from '../layouts';
import { NO_CONTROLS, World } from '../world';
import { gustNow, seedWind, WIND, windOf, windPhase, windStrength } from './wind';
import { SPECIALS } from './index';
import { Body, FRAME_MS, inOutlane, noGravity, place, run, tableWorld } from './testing';

const frames = (ms: number) => Math.ceil(ms / FRAME_MS);
const spec = LAYOUTS[4]!.special as Extract<NonNullable<(typeof LAYOUTS)[4]['special']>, { kind: 'wind' }>;

/** Gust start times and directions over `ms` of play, from `seed`. */
function gusts(seed: number, ms: number): string[] {
  const world = tableWorld(4);
  seedWind(world, seed);
  const out: string[] = [];
  const state = windOf(world)!;
  let warned = -1;
  for (let i = 0; i < frames(ms); i++) {
    world.step(NO_CONTROLS);
    if (world.takeEvents().includes('gust')) warned = world.time;
    const n = Object.values(world.shots.gust ?? {}).reduce((a, b) => a + b, 0);
    if (n > out.length) out.push(`${Math.round(state.gustAt)}:${state.dir}:${Math.round(state.gustAt - warned)}`);
  }
  return out;
}

describe('wind (Gale)', () => {
  it('only Gale has it', () => {
    for (let level = 0; level < LAYOUTS.length; level++) expect(windOf(tableWorld(level)) !== null).toBe(level === 4);
  });

  it('gusts come every 12-18 s, blow 3 s, are announced 1 s ahead, and repeat exactly with the same seed', () => {
    const a = gusts(5, 120000);
    expect(a).toEqual(gusts(5, 120000));
    expect(a).not.toEqual(gusts(6, 120000));
    expect(a.length).toBeGreaterThanOrEqual(6);
    const starts = a.map((g) => Number(g.split(':')[0]));
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(WIND.minGapMs - 1);
      expect(starts[i]! - starts[i - 1]!).toBeLessThanOrEqual(WIND.minGapMs + WIND.spreadMs + 1);
    }
    // The warning (the `gust` sound) comes about 1 s before it blows.
    for (const g of a) expect(Math.abs(Number(g.split(':')[2]) - WIND.warnMs)).toBeLessThan(20);
    // Both directions turn up.
    expect(new Set(a.map((g) => g.split(':')[1])).size).toBe(2);
  });

  it('never pushes a ball at or below y 620, in the plunger lane, or right by the wall it blows towards', () => {
    for (const dir of [-1, 1] as const) {
      for (let x = 20; x <= 580; x += 5)
        for (let y = 620; y <= 900; y += 10) expect(windStrength(spec, dir, x, y)).toBe(0);
      for (let y = 100; y < 620; y += 10) {
        expect(windStrength(spec, dir, 560, y)).toBe(0);
        expect(windStrength(spec, dir, dir < 0 ? 20 + 11 + WIND.wallGap : 540 - 11 - WIND.wallGap, y)).toBe(0);
      }
    }
    // In the stepped world too: a ball held at y 630 during a gust keeps its velocity.
    const world = tableWorld(4);
    noGravity(world);
    const ball = world.balls[0]!;
    place(ball, { x: 300, y: 630 });
    gustNow(world);
    run(world, frames(WIND.blowMs));
    expect(Math.abs(Body.getVelocity(ball.body).x)).toBeLessThan(1e-6);
  });

  it('pushes a ball above 620 sideways at 0.12 px/frame², but never faster than the wind', () => {
    const world = tableWorld(4);
    noGravity(world);
    const ball = world.balls[0]!;
    // Open air in the middle of the table, away from the funnel and the banks.
    place(ball, { x: 300, y: 400 });
    gustNow(world);
    const dir = windOf(world)!.dir;
    run(world, 10);
    expect(Body.getVelocity(ball.body).x * dir).toBeCloseTo(10 * WIND.accel, 1);
    place(ball, { x: 300, y: 400 }, { x: 0, y: 0 });
    run(world, 32);
    const vx = Body.getVelocity(ball.body).x * dir;
    expect(vx).toBeGreaterThan(WIND.drift - 0.3);
    expect(vx).toBeLessThanOrEqual(WIND.drift + 1e-6);
    // After the gust, nothing.
    run(world, frames(WIND.blowMs));
    expect(windPhase(world, windOf(world)!)).toBe('calm');
    const v0 = Body.getVelocity(ball.body).x;
    place(ball, { x: 300, y: 400 }, { x: v0, y: 0 });
    run(world, 5);
    expect(Body.getVelocity(ball.body).x).toBeCloseTo(v0, 1);
  });

  it('skips balls on a rail and held balls', () => {
    const world = tableWorld(4);
    noGravity(world);
    const ball = world.balls[0]!;
    gustNow(world);
    for (const setup of [() => (ball.layer = 'upper'), () => ((ball.layer = 'lower'), (ball.state = 'captured'))]) {
      setup();
      place(ball, { x: 300, y: 300 });
      run(world, 10);
      expect(Math.abs(Body.getVelocity(ball.body).x)).toBeLessThan(1e-6);
    }
  });

  it('a gust blowing all the time sends no more falling balls into an outlane than still air', () => {
    // Balls dropped from a grid over the open table fall with no flipper; count those that reach
    // an outlane, with no wind and with a gust held on each way.
    const count = (wind: -1 | 0 | 1) => {
      let lost = 0;
      for (let x = 100; x <= 460; x += 40)
        for (let y = 380; y <= 600; y += 55) {
          const features = wind === 0 ? FEATURES.filter((f) => !SPECIALS.includes(f)) : FEATURES;
          const world = new World(0, features);
          world.jumpToLevel(4);
          world.game.status = 'playing';
          const ball = world.balls[0]!;
          place(ball, { x, y }, { x: 0, y: 0 });
          for (let i = 0; i < 300 && world.game.ballsLeft === 3; i++) {
            const state = windOf(world);
            if (state && wind !== 0 && windPhase(world, state) !== 'blowing') {
              gustNow(world);
              state.dir = wind;
            }
            world.step(NO_CONTROLS);
            if (inOutlane(ball.body.position.x, ball.body.position.y)) {
              lost++;
              break;
            }
          }
        }
      return lost;
    };
    const still = count(0);
    const left = count(-1);
    const right = count(1);
    console.log(`outlane falls: still ${still}, wind left ${left}, wind right ${right}`);
    expect(left).toBeLessThanOrEqual(still + 2);
    expect(right).toBeLessThanOrEqual(still + 2);
  });
});
