/**
 * Tuning tool, skipped unless AUTOPLAY=1: a simple bot plays each table and reports points per
 * minute, minutes to reach the level target, time to get through the open door, and drains.
 *   AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false
 * SEED=<n> picks another random sequence (default 7), for runs that average several seeds.
 */
import { it } from 'vitest';
import type { Feature } from './features';
import { FEATURES } from './features/index';
import { parseDifficulty } from './difficulty';
import { LEVELS, targetFor } from './levels';
import { NO_CONTROLS, World, type Controls } from './world';
import { missionPlay, missions } from './missions-feature';

const FPS = 60;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const MINUTES = Number(env.MINUTES ?? 6);
/** `DIFFICULTY=easy|normal|hard` (issue 2b): whose targets the report measures against. Default normal. */
const DIFFICULTY = parseDifficulty(env.DIFFICULTY);
/** `NO_MISSIONS=1` (issue 3a): play without the missions feature, to compare points per minute. */
const PLAYED = env.NO_MISSIONS ? FEATURES.filter((f) => f !== missions) : FEATURES;
/** The door-shut run's level points before each step. */
const HELD = -1e9;

/** A simple bot: flips the near flipper as the ball arrives, launches with a random pull. */
function bot(world: World, state: { hold: number; side: 'left' | 'right' | null; pull: number; cool?: number }, rnd: () => number): Controls {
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
  if ((state.cool ?? 0) > 0) {
    state.cool!--;
    return c;
  }
  // Only over a flipper: a ball still rolling down an inlane guide (x < 145 or x > 410) is
  // left alone, or the flip is wasted and the ball rolls off the lowered flipper.
  if (y > 735 + rnd() * 30 && y < 815 && vy > -2 && x > 145 && x < 410) {
    state.side = x < 277.5 ? 'left' : 'right';
    state.hold = 10;
    c[state.side] = true;
  }
  return c;
}

it.skipIf(!env.AUTOPLAY)('autoplay', () => {
  let seed = Number(env.SEED ?? 7);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let level = 0; level < LEVELS.length; level++) {
    // (a) scoring rate and drains with the door closed.
    const toyCount = { shots: {} as Record<string, number>, frames: 0 };
    const w = new World(0, [...PLAYED, toyCounter(level, toyCount)]);
    w.jumpToLevel(level);
    const s = { hold: 0, side: null as 'left' | 'right' | null, pull: 0 };
    let drains = 0;
    let ramps = 0;
    let points = 0;
    const frames = MINUTES * 60 * FPS;
    const target = targetFor(LEVELS[level]!, DIFFICULTY);
    for (let i = 0; i < frames; i++) {
      // Keep the door shut and the game going: the level points are held far below 0 (and counted
      // here), so the door never opens and the bot stays on this level for the whole run. (Issue
      // 3a: not at 0, or one big award, a mission set's 5,000 on Buttercup, opens the door.)
      w.game.levelScore = HELD;
      const before = w.game.ballsLeft;
      w.step(bot(w, s, rnd));
      points += w.game.levelScore - HELD;
      if (w.game.ballsLeft < before) drains++;
      ramps += w.takeEvents().filter((e) => e === 'ramp').length;
      w.game.ballsLeft = 3;
      if (w.game.status === 'gameOver') w.game.status = 'ready';
    }
    const ppm = points / MINUTES;
    // (b) time to get through the open door, from serving a ball.
    const times: number[] = [];
    let d = new World();
    d.jumpToLevel(level);
    d.forceDoorOpen();
    let t0 = 0;
    const s2 = { hold: 0, side: null as 'left' | 'right' | null, pull: 0 };
    let doorDrains = 0;
    const wins: { bonus: number; score: number }[] = [];
    for (let i = 0; i < frames; i++) {
      const before = d.game.ballsLeft;
      d.step(bot(d, s2, rnd));
      if (d.game.ballsLeft < before) doorDrains++;
      d.game.ballsLeft = 3;
      if (d.game.status === 'won' && d.game.winBonus) wins.push({ bonus: d.game.winBonus.total, score: d.game.score });
      if (d.transition || d.game.status === 'won') {
        times.push((i - t0) / FPS);
        t0 = i;
        d = new World();
        d.jumpToLevel(level);
        d.forceDoorOpen();
      }
    }
    const avgDoor = times.length ? times.reduce((a, b) => a + b, 0) / times.length : Infinity;
    const run: Run = { level, ppm, target, drains, times, avgDoor, doorDrains, toys: toyCount };
    run.ramps = ramps;
    run.wins = wins;
    console.log(`L${level + 1} ${LEVELS[level]!.pony.padEnd(16)} ` + COLUMNS.map((c) => `${c.title}=${c.value(run)}`).join(' '));
  }
}, 900000);

/** What one level's run measured. */
interface Run {
  level: number;
  /** Points per minute with the door kept shut. */
  ppm: number;
  target: number;
  drains: number;
  /** Seconds from a serve to each door entry (or win). */
  times: number[];
  avgDoor: number;
  doorDrains: number;
  /** Ramps made with the door kept shut (issue 1a). */
  ramps?: number;
  /** Wins in the door run (issue 3c): the win bonus and the score with it. The bot keeps 3 balls, so 2 are spare. */
  wins?: { bonus: number; score: number }[];
  /**
   * Door-shut run: shots per kind and the frames played, both counted only while the bot is on
   * this level (since issue 2a the run never leaves it, so mins-on-level equals MINUTES).
   */
  toys: { shots: Record<string, number>; frames: number };
}

/**
 * Counts shots (issue 1b's toys) and frames while the world is on `level`. Also (issue 3a) the
 * missions done, as `mission1`..`mission3`, and the multiballs started, as `multiballs`.
 */
function toyCounter(level: number, count: Run['toys']): Feature {
  const add = (key: string) => (count.shots[key] = (count.shots[key] ?? 0) + 1);
  let multiball = false;
  return {
    onScore: (world, kind) => {
      if (world.game.level !== level) return;
      if (kind === 'mission') add(`mission${missionPlay(world).state.index}`);
      if (kind === 'missionSet') add('mission3');
    },
    onSubstep: (world) => {
      if (world.multiballActive && !multiball && world.game.level === level) add('multiballs');
      multiball = world.multiballActive;
    },
    onShot: (world, kind) => {
      if (world.game.level === level) count.shots[kind] = (count.shots[kind] ?? 0) + 1;
    },
    onStep: (world) => {
      if (world.game.level === level) count.frames += 1;
    },
  };
}

/** The report's columns, in order. A later issue adds a column as one entry. */
const COLUMNS: { title: string; value: (run: Run) => string }[] = [
  { title: 'ppm', value: (r) => Math.round(r.ppm).toString().padStart(6) },
  { title: 'min-to-target', value: (r) => (r.target / r.ppm).toFixed(1).padStart(5) },
  { title: 'drains/min', value: (r) => (r.drains / MINUTES).toFixed(1) },
  { title: 'door-entries', value: (r) => String(r.times.length) },
  { title: 'avg-secs-to-door', value: (r) => r.avgDoor.toFixed(0) },
  { title: 'drains-while-door-open/min', value: (r) => (r.doorDrains / MINUTES).toFixed(1) },
  { title: 'ramps/min', value: (r) => ((r.ramps ?? 0) / MINUTES).toFixed(1) },
  { title: 'toys/min(spin,saucer,mover)', value: (r) =>
      ['spinnerStart', 'saucer', 'mover'].map((k) => (((r.toys.shots[k] ?? 0) * 60 * FPS) / Math.max(1, r.toys.frames)).toFixed(1)).join('/') },
  { title: 'mins-on-level', value: (r) => (r.toys.frames / 60 / FPS).toFixed(1) },
  { title: `target(${DIFFICULTY})`, value: (r) => String(r.target) },
  { title: 'missions/10min(1,2,3)', value: (r) => ['mission1', 'mission2', 'mission3'].map((k) => per10(r, k)).join('/') },
  { title: 'multiballs/10min', value: (r) => per10(r, 'multiballs') },
  { title: 'specials/min', value: (r) =>
      (((['butterfly', 'appleDrop', 'balloon', 'prism', 'gust', 'magnet'].reduce((n, k) => n + (r.toys.shots[k] ?? 0), 0)) * 60 * FPS) / Math.max(1, r.toys.frames)).toFixed(1) },
  {
    title: 'win-bonus (share of the door run score, = minutes of play at ppm)',
    value: (r) => {
      const wins = r.wins ?? [];
      if (wins.length === 0) return '-';
      const bonus = wins.reduce((a, w) => a + w.bonus, 0) / wins.length;
      const share = wins.reduce((a, w) => a + w.bonus / w.score, 0) / wins.length;
      // The door run scores almost nothing besides the bonus, so the share is near 100%; the minutes
      // are what the bonus is worth in play at this table's rate.
      return `${Math.round(bonus)} (${Math.round(share * 100)}%, ${(bonus / r.ppm).toFixed(1)} min)`;
    },
  },
];

/** Issue 3a: a door-shut count per 10 minutes on the level. */
function per10(r: Run, key: string): string {
  return (((r.toys.shots[key] ?? 0) * 10 * 60 * FPS) / Math.max(1, r.toys.frames)).toFixed(1);
}
