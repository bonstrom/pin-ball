/**
 * Fairness check for the pony specials (issue 3b), skipped unless AUTOPLAY=1. The fixed autoplay
 * bot (the same rules as `src/autoplay.test.ts`, copied because a test file cannot import another)
 * plays each table with the door shut, once with the specials and once without, over several
 * seeds, and prints drains per minute, points per minute and how often the special fired.
 *
 *   AUTOPLAY=1 MINUTES=30 SEEDS=7,99,12345 LEVELS=1-6 npx vitest run src/specials/specials-autoplay.test.ts --silent=false
 */
import { it } from 'vitest';
import type { Feature } from '../features';
import { FEATURES } from '../features/index';
import { LEVELS } from '../levels';
import { NO_CONTROLS, World, type Controls } from '../world';
import { SPECIALS } from './index';

const FPS = 60;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const MINUTES = Number(env.MINUTES ?? 6);
const SEEDS = (env.SEEDS ?? '7,99,12345').split(',').map(Number);
const [FIRST, LAST] = (env.LEVELS ?? '1-6').split('-').map(Number) as [number, number?];

/** The shot kinds each special reports, by level. */
const FIRES = ['butterfly', 'apple', 'balloon', 'prism', 'gust', 'magnet'];

interface Bot {
  hold: number;
  side: 'left' | 'right' | null;
  pull: number;
  cool: number;
}

/** The autoplay bot: flips the near flipper as the ball arrives, launches with a random pull. */
function bot(world: World, state: Bot, rnd: () => number): Controls {
  const c: Controls = { ...NO_CONTROLS };
  if (world.ballOnPlunger) {
    if (state.pull === 0) state.pull = 20 + Math.floor(rnd() * 40);
    state.pull--;
    c.down = state.pull > 0;
    return c;
  }
  const { x, y } = world.ball.position;
  const vy = world.ball.velocity.y;
  if (state.hold > 0) {
    state.hold--;
    c[state.side!] = true;
    if (state.hold === 0) state.cool = 18;
    return c;
  }
  if (state.cool > 0) {
    state.cool--;
    return c;
  }
  if (y > 735 + rnd() * 30 && y < 815 && vy > -2 && x > 145 && x < 410) {
    state.side = x < 277.5 ? 'left' : 'right';
    state.hold = 10;
    c[state.side] = true;
  }
  return c;
}

/** One door-shut run on `level`: drains, points and special fires. */
function play(level: number, seed: number, specials: boolean): { drains: number; points: number; fires: number } {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let fires = 0;
  const counter: Feature = { onShot: (_, kind) => void (FIRES.includes(kind) && fires++) };
  const features = [...FEATURES.filter((f) => specials || !SPECIALS.includes(f)), counter];
  const world = new World(0, features);
  world.jumpToLevel(level);
  const state: Bot = { hold: 0, side: null, pull: 0, cool: 0 };
  let drains = 0;
  let points = 0;
  for (let i = 0; i < MINUTES * 60 * FPS; i++) {
    world.game.levelScore = 0;
    const before = world.game.ballsLeft;
    world.step(bot(world, state, rnd));
    points += world.game.levelScore;
    if (world.game.ballsLeft < before) drains++;
    world.takeEvents();
    world.game.ballsLeft = 3;
    if (world.game.status === 'gameOver') world.game.status = 'ready';
  }
  return { drains, points, fires };
}

it.skipIf(!env.AUTOPLAY)('specials on and off: drains and points per minute', () => {
  const rows: string[] = [];
  for (let level = FIRST - 1; level < (LAST ?? FIRST); level++) {
    const sum = { on: { drains: 0, points: 0, fires: 0 }, off: { drains: 0, points: 0, fires: 0 } };
    const per: string[] = [];
    for (const seed of SEEDS) {
      const on = play(level, seed, true);
      const off = play(level, seed, false);
      for (const k of ['drains', 'points', 'fires'] as const) {
        sum.on[k] += on[k];
        sum.off[k] += off[k];
      }
      per.push(`seed ${seed}: drains/min ${(off.drains / MINUTES).toFixed(2)} -> ${(on.drains / MINUTES).toFixed(2)}`);
    }
    const n = SEEDS.length * MINUTES;
    const dOff = sum.off.drains / n;
    const dOn = sum.on.drains / n;
    rows.push(
      `L${level + 1} ${LEVELS[level]!.pony.padEnd(10)} drains/min off ${dOff.toFixed(2)} on ${dOn.toFixed(2)} (${(((dOn - dOff) / dOff) * 100).toFixed(0)} %)` +
        ` ppm off ${Math.round(sum.off.points / n)} on ${Math.round(sum.on.points / n)} (${(((sum.on.points - sum.off.points) / sum.off.points) * 100).toFixed(0)} %)` +
        ` special fires/min ${(sum.on.fires / n).toFixed(2)}   [${per.join('; ')}]`,
    );
  }
  console.log(`${MINUTES} min per run, seeds ${SEEDS.join(', ')}\n${rows.join('\n')}`);
}, 3_600_000);
