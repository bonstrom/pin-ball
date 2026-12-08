/** The feature seam: a test feature registered in a test world gets every hook at the right moment. */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { PHYSICS, POINTS, TABLE } from './config';
import type { Feature } from './features';
import { FEATURES } from './features/index';
import { LEVELS } from './levels';
import { DOOR } from './table';
import { NO_CONTROLS, World, type Ball, type BallEndReason, type Controls } from './world';

const { Bodies, Body, Composite } = Matter;

function run(world: World, frames: number, controls: Partial<Controls> = {}): void {
  for (let i = 0; i < frames; i++) world.step({ ...NO_CONTROLS, ...controls });
}

/** Drops the first ball into the drain. */
function drainNow(world: World): void {
  world.game.status = 'playing';
  Body.setPosition(world.ball, { x: TABLE.centerX, y: 860 });
  Body.setVelocity(world.ball, { x: 0, y: 0 });
  run(world, 30);
}

/** A feature that records every hook call; `extra` adds or overrides members. */
function recorder(extra: Partial<Feature> = {}) {
  const log: string[] = [];
  const feature: Feature = {
    onBuildLevel: () => log.push('build'),
    onStep: (_, dt) => log.push(`step ${dt.toFixed(2)}`),
    onSubstep: (_, dt) => log.push(`sub ${dt.toFixed(2)}`),
    onShot: (_, kind, id) => log.push(`shot ${kind}:${id}`),
    onScore: (_, kind, points) => log.push(`score ${kind} ${points}`),
    onBallServed: (_, __, saved) => log.push(`served ${saved}`),
    onBallEnd: (_, __, reason) => log.push(`end ${reason}`),
    onBallRemoved: () => log.push('removed'),
    ...extra,
  };
  return { log, feature };
}

describe('features', () => {
  it('every registered feature is a hook object, listed once', () => {
    for (const f of FEATURES) expect(typeof f).toBe('object');
    expect(new Set(FEATURES).size).toBe(FEATURES.length);
    // No hit kind is handled twice: building a world would throw.
    expect(() => new World()).not.toThrow();
  });

  it('builds the level, then serves the ball', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    expect(log).toEqual(['build', 'served false']);
    world.jumpToLevel(2);
    expect(log.slice(2)).toEqual(['build', 'served false']);
  });

  it('onSubstep runs 8 times per step, before the physics update, and onStep once', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    const times: number[] = [];
    feature.onSubstep = (w) => times.push(w.time);
    log.length = 0;
    const before = world.time;
    run(world, 1);
    expect(times).toHaveLength(PHYSICS.substeps);
    // Each call comes before its substep's Engine.update moves the clock.
    expect(times[0]).toBe(before);
    expect(log).toEqual([`step ${PHYSICS.stepMs.toFixed(2)}`]);
  });

  it('is not stepped while paused', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    world.game.status = 'paused';
    log.length = 0;
    run(world, 3);
    expect(log).toEqual([]);
  });

  it('onBallEnd runs before the score is final: points scored there count before game over', () => {
    let statusAtEnd = '';
    const { log, feature } = recorder({
      onBallEnd: (w, _, reason) => {
        log.push(`end ${reason}`);
        statusAtEnd = w.game.status;
        w.scorePoints(10);
      },
    });
    const world = new World(0, [feature]);
    world.game.ballsLeft = 1;
    drainNow(world);
    expect(statusAtEnd).toBe('playing');
    expect(world.game.status).toBe('gameOver');
    expect(world.game.score).toBe(10 * LEVELS[0]!.multiplier);
    expect(world.game.highScore).toBe(world.game.score);
    expect(log).toContain('end drain');
    expect(log).toContain(`score points ${10 * LEVELS[0]!.multiplier}`);
  });

  it('a ball saved by the ball saver gets no onBallEnd but is served again', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    run(world, 30);
    run(world, 60, { down: true });
    run(world, 120);
    expect(world.ballSaveActive).toBe(true);
    log.length = 0;
    Body.setPosition(world.ball, { x: TABLE.centerX, y: 860 });
    run(world, 30);
    expect(log.filter((l) => !l.startsWith('s'))).toEqual([]);
    expect(log).toContain('served true');
    expect(world.ballSaves).toBe(1);
  });

  it('a drain with another ball on the table calls onBallRemoved only', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    world.game.status = 'playing';
    const removed: Ball[] = [];
    feature.onBallRemoved = (_, ball) => removed.push(ball);
    const extra = world.addBall({ x: TABLE.centerX, y: 400 });
    log.length = 0;
    Body.setPosition(extra.body, { x: TABLE.centerX, y: 860 });
    run(world, 30);
    expect(removed).toEqual([extra]);
    expect(log.some((l) => l.startsWith('end'))).toBe(false);
    expect(world.game.ballsLeft).toBe(3);
  });

  it('door and star call onBallEnd before the level changes or the game is won', () => {
    const reasons: [BallEndReason, number, string][] = [];
    const { feature } = recorder({ onBallEnd: (w, _, reason) => reasons.push([reason, w.game.level, w.game.status]) });
    const world = new World(0, [feature]);
    world.game.status = 'playing';
    world.forceDoorOpen();
    world.ballFlipped = true;
    Body.setPosition(world.ball, { x: DOOR.x, y: 70 });
    Body.setVelocity(world.ball, { x: 0, y: -14 });
    run(world, 20);
    expect(reasons).toEqual([['door', 0, 'playing']]);

    const final = new World(0, [feature]);
    final.jumpToLevel(LEVELS.length - 1);
    final.game.status = 'playing';
    final.forceDoorOpen();
    final.ballFlipped = true;
    const { x, y } = final.finalTarget!.position;
    Body.setPosition(final.ball, { x, y: y + 60 });
    Body.setVelocity(final.ball, { x: 0, y: -12 });
    run(final, 15);
    expect(reasons[1]).toEqual(['star', LEVELS.length - 1, 'playing']);
    expect(final.game.status).toBe('won');
  });

  it('a feature hit handler fires for its label kind; a duplicate kind throws', () => {
    const hits: [string, string][] = [];
    const feature: Feature = {
      hits: { thing: (_, mover, other) => hits.push([mover.label, other.label]) },
      onBuildLevel: (w) => w.addBody(Bodies.circle(280, 580, 20, { isStatic: true, label: 'thing:7' })),
    };
    const world = new World(0, [feature]);
    world.game.status = 'playing';
    Body.setPosition(world.ball, { x: 280, y: 540 });
    Body.setVelocity(world.ball, { x: 0, y: 4 });
    run(world, 10);
    expect(hits[0]).toEqual(['ball', 'thing:7']);

    expect(() => new World(0, [{ hits: { bumper: () => undefined } }])).toThrow(/bumper/);
    expect(() => new World(0, [feature, feature])).toThrow(/thing/);
  });

  it('bodies added with addBody are removed on a level change', () => {
    let body: Matter.Body | null = null;
    const world = new World(0, [{ onBuildLevel: (w) => w.addBody((body = Bodies.circle(300, 450, 20, { isStatic: true }))) }]);
    const first = body!;
    expect(Composite.allBodies(world.engine.world)).toContain(first);
    world.jumpToLevel(1);
    expect(Composite.allBodies(world.engine.world)).not.toContain(first);
    expect(Composite.allBodies(world.engine.world)).toContain(body);
  });

  it('shot counts the hit and reaches onShot; existing elements report through it', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    world.shot('ramp', 'left');
    world.shot('ramp', 'left');
    world.shot('spinnerStart');
    expect(world.shots).toEqual({ ramp: { left: 2 }, spinnerStart: { '': 1 } });
    expect(log).toContain('shot ramp:left');

    world.game.status = 'playing';
    const bumper = world.table.bumpers[0]!;
    Body.setPosition(world.ball, { x: bumper.x, y: bumper.y - bumper.r - 15 });
    Body.setVelocity(world.ball, { x: 0, y: 3 });
    run(world, 8);
    expect(world.shots.bumper).toEqual({ '0': 1 });
    expect(log).toContain('shot bumper:0');
    expect(log).toContain(`score bumper ${POINTS.bumper * LEVELS[0]!.multiplier}`);

    world.jumpToLevel(1);
    expect(world.shots).toEqual({});
  });

  it('onShot tells who made the shot: the ball, or null for a bullet', () => {
    const shots: [string, string, Ball | null][] = [];
    const world = new World(0, [{ onShot: (_, kind, id, ball) => shots.push([kind, id, ball]) }]);
    world.game.status = 'playing';
    const extra = world.addBall({ x: 400, y: 400 });
    world.shot('ramp', 'left', extra);
    world.shot('combo');
    expect(shots).toEqual([
      ['ramp', 'left', extra],
      ['combo', '', null],
    ]);

    // A ball on a bumper passes itself.
    shots.length = 0;
    const bumper = world.table.bumpers[0]!;
    Body.setPosition(extra.body, { x: bumper.x, y: bumper.y - bumper.r - 15 });
    Body.setVelocity(extra.body, { x: 0, y: 3 });
    run(world, 8);
    expect(shots.find(([kind]) => kind === 'bumper')?.[2]).toBe(extra);

    // A bullet on a bumper passes null.
    shots.length = 0;
    world.charge.value = world.charge.threshold;
    run(world, 1, { space: true, spacePressed: true });
    run(world, 1);
    const bullet = world.bullets[0]!.body;
    Body.setPosition(bullet, { x: bumper.x, y: bumper.y + bumper.r + 12 });
    Body.setVelocity(bullet, { x: 0, y: -10 });
    run(world, 6);
    const hit = shots.find(([kind, id]) => kind === 'bumper' && id === '0');
    expect(hit).toBeDefined();
    expect(hit![2]).toBeNull();
  });

  it('two multipliers of 2 give ×4; they are cleared on a level change', () => {
    const { log, feature } = recorder();
    const world = new World(0, [feature]);
    world.jumpToLevel(1);
    const level = LEVELS[1]!.multiplier;
    world.setMultiplier('multiball', 2);
    world.setMultiplier('prism', 2);
    expect(world.score('bumper').points).toBe(POINTS.bumper * level * 4);
    expect(log).toContain(`score bumper ${POINTS.bumper * level * 4}`);
    world.clearMultiplier('prism');
    expect(world.scorePoints(250, 'ball', 'combo').points).toBe(250 * level * 2);
    world.jumpToLevel(2);
    expect(world.multipliers.size).toBe(0);
    expect(world.score('bumper').points).toBe(POINTS.bumper * LEVELS[2]!.multiplier);
  });

  it('holdServe delays the next serve; skipHold ends it early', () => {
    const feature: Feature = { onBallEnd: (w) => w.holdServe(1000) };
    const world = new World(0, [feature]);
    drainNow(world);
    expect(world.game.ballsLeft).toBe(2);
    expect(world.serveHeld).toBe(true);
    expect(world.balls[0]!.state).toBe('parked');
    run(world, 30);
    expect(world.serveHeld).toBe(true);
    run(world, 40);
    expect(world.serveHeld).toBe(false);
    expect(world.ballOnPlunger).toBe(true);

    drainNow(world);
    expect(world.serveHeld).toBe(true);
    world.skipHold();
    expect(world.serveHeld).toBe(false);
    expect(world.ballOnPlunger).toBe(true);
    expect(world.balls[0]!.state).toBe('live');
  });

  it('with no hold the next ball is served at once', () => {
    const world = new World(0, [recorder().feature]);
    drainNow(world);
    expect(world.serveHeld).toBe(false);
    expect(world.ballOnPlunger).toBe(true);
  });
});
