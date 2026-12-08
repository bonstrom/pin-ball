/** All pony specials together (issue 3b): no bodies, several balls, rails, level changes, `?special=now`. */
import { describe, expect, it } from 'vitest';
import { applyDevSettings } from '../dev';
import { FEATURES } from '../features/index';
import { LAYOUTS } from '../layouts';
import { LEVELS } from '../levels';
import { startMultiball } from '../multiball';
import { serveAtRamp } from '../ramps';
import { TABLE } from '../config';
import { NO_CONTROLS, World, type Controls } from '../world';
import { appleOf } from './apple';
import { balloonOf } from './balloon';
import { butterfliesOf } from './butterflies';
import { SPECIALS, triggerSpecial } from './index';
import { magnetOf } from './magnet';
import { prismOf } from './prism';
import { windOf, windPhase } from './wind';
import { run, tableWorld } from './testing';

/** The shot kinds each table's special reports. */
const KINDS = [['butterfly'], ['appleDrop', 'apple'], ['balloon'], ['prism'], ['gust'], ['magnet']];

/** Flips whichever flipper has a live ball coming down over it (the autoplay bot's rule, for every ball). */
function flips(world: World): Controls {
  const c: Controls = { ...NO_CONTROLS };
  for (const { body, state } of world.balls) {
    if (state !== 'live') continue;
    const { x, y } = body.position;
    if (y > 745 && y < 815 && body.velocity.y > -0.3 && x > 145 && x < 410) c[x < TABLE.centerX ? 'left' : 'right'] = true;
  }
  return c;
}

describe('pony specials', () => {
  it('one per table, each of its own kind, matching the reserved zones', () => {
    expect(LAYOUTS.map((l) => l.special?.kind)).toEqual(['butterflies', 'apple', 'balloon', 'prism', 'wind', 'magnet']);
  });

  it.each(LEVELS.map((l, i) => [i, l.pony] as const))('level %i (%s): the special adds no physics body', (level) => {
    const off = new World(0, FEATURES.filter((f) => !SPECIALS.includes(f)));
    off.jumpToLevel(level);
    const on = new World();
    on.jumpToLevel(level);
    triggerSpecial(on);
    run(on, 30);
    expect(on.engine.world.bodies.length).toBe(off.engine.world.bodies.length);
  });

  it.each(LEVELS.map((l, i) => [i, l.pony] as const))(
    'level %i (%s): with three balls and a ball on a rail, the special works, never throws and keeps every ball on the table',
    (level) => {
      const world = tableWorld(level);
      run(world, 30);
      run(world, 60, { down: true });
      run(world, 1);
      expect(startMultiball(world)).toBe(true);
      triggerSpecial(world);
      let railed = false;
      let fired = 0;
      const count = () => KINDS[level]!.reduce((n, kind) => n + Object.values(world.shots[kind] ?? {}).reduce((a, b) => a + b, 0), 0);
      // Stop if a big multiplied award opened the door and a ball went through (×16 on Crystal).
      for (let frame = 0; frame < 60 * 60 && world.game.level === level && !world.transition; frame++) {
        world.game.ballsLeft = 3;
        world.game.levelScore = 0;
        if (world.game.status === 'gameOver') world.game.status = 'playing';
        if (!world.multiballActive && world.game.status === 'playing') startMultiball(world);
        if (frame % 600 === 300) {
          // Put a ball on the first ramp now and then, and set the special off again.
          serveAtRamp(world);
          triggerSpecial(world);
        }
        world.step(flips(world));
        world.takeEvents();
        if (world.game.level === level) fired = Math.max(fired, count());
        railed ||= world.balls.some((b) => b.layer === 'upper');
        expect(world.balls.length).toBeLessThanOrEqual(3);
        for (const b of world.balls.filter((x) => x.state !== 'parked')) {
          const { x, y } = b.body.position;
          expect(x).toBeGreaterThan(TABLE.left - 5);
          expect(x).toBeLessThan(TABLE.right + 5);
          expect(y).toBeGreaterThan(0);
        }
      }
      expect(railed).toBe(true);
      expect(fired).toBeGreaterThan(0);
    },
    60000,
  );

  it('they stop during a level transition and start clean on the next table', () => {
    for (let level = 0; level < LEVELS.length - 1; level++) {
      const world = tableWorld(level);
      triggerSpecial(world);
      run(world, 20);
      world.forceDoorOpen();
      world.endBall(world.balls[0]!, 'door');
      expect(world.transition).not.toBeNull();
      const score = world.game.score;
      run(world, 60);
      // Nothing scores while the table changes (the specials, and everything else).
      expect(world.game.score).toBe(score);
      run(world, 120);
      expect(world.game.level).toBe(level + 1);
      expect(world.multipliers.size).toBe(0);
      const states = [butterfliesOf(world), appleOf(world), balloonOf(world), prismOf(world), windOf(world), magnetOf(world)];
      expect(states.filter((s) => s !== null)).toHaveLength(1);
      expect(states[level]).toBeNull();
      expect(states[level + 1]).not.toBeNull();
    }
  });

  it('?special=now sets off the table special', () => {
    const now = (level: number) => {
      const world = new World();
      applyDevSettings(world, `?level=${level + 1}&special=now`);
      return world;
    };
    expect(appleOf(now(1))!.apple).not.toBeNull();
    expect(now(2).balls[0]!.state).toBe('captured');
    expect(prismOf(now(3))!.phase).toBe('lit');
    const gale = now(4);
    run(gale, 1);
    expect(windPhase(gale, windOf(gale)!)).toBe('blowing');
    const nova = now(5);
    run(nova, 3);
    expect(nova.shots.magnet).toEqual({ '': 1 });
    expect(butterfliesOf(now(0))!.flies.every((f) => f.backAt === 0)).toBe(true);
  });
});
