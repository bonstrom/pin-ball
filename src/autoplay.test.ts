/**
 * Tuning tool, skipped unless AUTOPLAY=1: a simple bot plays each table and reports points per
 * minute, minutes to reach the level target, time to get through the open door, and drains.
 *   AUTOPLAY=1 MINUTES=6 npx vitest run src/autoplay.test.ts --silent=false
 */
import { it } from 'vitest';
import { LEVELS } from './levels';
import { NO_CONTROLS, World, type Controls } from './world';

const FPS = 60;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const MINUTES = Number(env.MINUTES ?? 6);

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
  if (y > 735 + rnd() * 30 && y < 815 && vy > -2) {
    state.side = x < 277.5 ? 'left' : 'right';
    state.hold = 10;
    c[state.side] = true;
  }
  return c;
}

it.skipIf(!env.AUTOPLAY)('autoplay', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let level = 0; level < LEVELS.length; level++) {
    // (a) scoring rate and drains with the door closed.
    const w = new World();
    w.jumpToLevel(level);
    const s = { hold: 0, side: null as 'left' | 'right' | null, pull: 0 };
    let drains = 0;
    const frames = MINUTES * 60 * FPS;
    const target = LEVELS[level]!.target;
    for (let i = 0; i < frames; i++) {
      // Keep the door shut and the game going.
      w.game.doorOpen = true;
      const before = w.game.ballsLeft;
      w.step(bot(w, s, rnd));
      if (w.game.ballsLeft < before) drains++;
      w.game.ballsLeft = 3;
      if (w.game.status === 'gameOver') w.game.status = 'ready';
    }
    const ppm = w.game.levelScore / MINUTES;
    // (b) time to get through the open door, from serving a ball.
    const times: number[] = [];
    let d = new World();
    d.jumpToLevel(level);
    d.forceDoorOpen();
    let t0 = 0;
    const s2 = { hold: 0, side: null as 'left' | 'right' | null, pull: 0 };
    let doorDrains = 0;
    for (let i = 0; i < frames; i++) {
      const before = d.game.ballsLeft;
      d.step(bot(d, s2, rnd));
      if (d.game.ballsLeft < before) doorDrains++;
      d.game.ballsLeft = 3;
      if (d.transition || d.game.status === 'won') {
        times.push((i - t0) / FPS);
        t0 = i;
        d = new World();
        d.jumpToLevel(level);
        d.forceDoorOpen();
      }
    }
    const avgDoor = times.length ? times.reduce((a, b) => a + b, 0) / times.length : Infinity;
    console.log(
      `L${level + 1} ${LEVELS[level]!.pony.padEnd(16)} ppm=${Math.round(ppm).toString().padStart(6)} ` +
        `min-to-target=${(target / ppm).toFixed(1).padStart(5)} drains/min=${(drains / MINUTES).toFixed(1)} ` +
        `door-entries=${times.length} avg-secs-to-door=${avgDoor.toFixed(0)} drains-while-door-open/min=${(doorDrains / MINUTES).toFixed(1)}`,
    );
  }
}, 900000);
