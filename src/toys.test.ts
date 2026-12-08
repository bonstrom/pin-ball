/** Table toys (issue 1b), proven on Cider's table by stepping the real world. */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { capture, capturesOf } from './capture';
import { PHYSICS, POINTS, TABLE } from './config';
import type { Feature } from './features';
import { FEATURES } from './features/index';
import { LAYOUTS } from './layouts';
import { LEVELS } from './levels';
import { ballsDrawnByCore } from './render/hooks';
import { CATEGORY } from './table';
import { halfTurnsFor, MOVER, moverPosition, SAUCER, SPINNER, toys, toysOf } from './toys';
import { NO_CONTROLS, World, type Ball } from './world';

const { Bodies, Body, Composite } = Matter;

const CIDER = 1;
const MULT = LEVELS[CIDER]!.multiplier;
const layout = LAYOUTS[CIDER]!;
const spinner = layout.spinners![0]!;
const saucer = layout.saucers![0]!;
const moverSpec = layout.movers![0]!;

const run = (world: World, frames: number) => {
  for (let i = 0; i < frames; i++) world.step(NO_CONTROLS);
};

/** Cider, in play, recording every award by kind. */
function cider() {
  const scores: [string, number][] = [];
  const recorder: Feature = { onScore: (_, kind, points) => scores.push([kind, points]) };
  const world = new World(0, [...FEATURES, recorder]);
  world.jumpToLevel(CIDER);
  world.game.status = 'playing';
  const pointsFor = (kind: string) => scores.filter(([k]) => k === kind).reduce((sum, [, p]) => sum + p, 0);
  return { world, scores, pointsFor };
}

function place(body: Matter.Body, x: number, y: number, vx = 0, vy = 0) {
  Body.setPosition(body, { x, y });
  Body.setVelocity(body, { x: vx, y: vy });
}

/** A magic sparkle in flight at (x, y), as `World.fire` makes it. */
function bullet(world: World, x: number, y: number, vx: number, vy: number) {
  const body = Bodies.circle(x, y, 6, {
    label: 'bullet',
    friction: 0,
    frictionAir: 0,
    collisionFilter: { category: CATEGORY.BULLET, mask: CATEGORY.TABLE | CATEGORY.BALL | CATEGORY.GATE | CATEGORY.DOOR },
  });
  Body.setVelocity(body, { x: vx, y: vy });
  Composite.add(world.engine.world, body);
  world.bullets.push({ body, ageMs: 0 });
  return body;
}

/** Steps until `done` (at most `frames`); returns the frames taken, or -1. */
function until(world: World, frames: number, done: () => boolean): number {
  for (let i = 0; i < frames; i++) {
    world.step(NO_CONTROLS);
    if (done()) return i + 1;
  }
  return -1;
}

describe('Cider has the three toys', () => {
  it('builds a body for each, removed again on a level change', () => {
    const { world } = cider();
    const t = toysOf(world);
    expect(t.spinners.map((s) => s.body.label)).toEqual([`spinner:${spinner.id}`]);
    expect(t.saucers.map((s) => s.body.label)).toEqual([`saucer:${saucer.id}`]);
    expect(t.movers.map((m) => m.body.label)).toEqual([`mover:${moverSpec.id}`]);
    const bodies = world.engine.world.bodies;
    for (const toy of [...t.spinners, ...t.saucers, ...t.movers]) expect(bodies).toContain(toy.body);
    world.jumpToLevel(0);
    expect(toysOf(world).spinners).toEqual([]);
    for (const toy of [...t.spinners, ...t.saucers, ...t.movers]) expect(world.engine.world.bodies).not.toContain(toy.body);
  });

  it('every table builds the toys its layout lists (issue 2a placed them on all six)', () => {
    LAYOUTS.forEach((l, i) => {
      const world = new World();
      world.jumpToLevel(i);
      const t = toysOf(world);
      expect(t.spinners.map((x) => x.spec), `level ${i}`).toEqual(l.spinners ?? []);
      expect(t.saucers.map((x) => x.spec), `level ${i}`).toEqual(l.saucers ?? []);
      expect(t.movers.map((x) => x.spec), `level ${i}`).toEqual(l.movers ?? []);
    });
  });
});

describe('spinner', () => {
  /** A ball dropped down the right-hand lane through the spinner at `speed`; the spin it starts. */
  function spinAt(speed: number) {
    const { world, pointsFor } = cider();
    place(world.ball, spinner.x, spinner.y - 30, 0, speed);
    const toy = toysOf(world).spinners[0]!;
    const frames = until(world, 30, () => toy.omega > 0);
    expect(frames, `speed ${speed}`).toBeGreaterThan(0);
    const goal = toy.goal;
    until(world, 200, () => toy.omega === 0);
    return { world, toy, goal, pointsFor };
  }

  it('turns in proportion to the speed and is capped at 12 turns', () => {
    expect(halfTurnsFor(0.2)).toBe(1);
    expect(halfTurnsFor(5)).toBe(6);
    expect(halfTurnsFor(10)).toBe(12);
    expect(halfTurnsFor(30)).toBe(SPINNER.maxHalfTurns);
    expect(SPINNER.maxHalfTurns).toBe(24);
    const goals = [3, 6, 10, 28].map((speed) => spinAt(speed).goal);
    for (let i = 1; i < goals.length; i++) expect(goals[i]).toBeGreaterThan(goals[i - 1]!);
    expect(goals[3]).toBe(SPINNER.maxHalfTurns);
  });

  it('scores 20 per half-turn, reports every half-turn and the start once', () => {
    const { world, goal, pointsFor } = spinAt(8);
    const halfTurns = Math.floor(goal);
    expect(halfTurns).toBeGreaterThanOrEqual(halfTurnsFor(6));
    expect(world.shots.spinner?.[spinner.id]).toBe(halfTurns);
    expect(world.shots.spinnerStart?.[spinner.id]).toBe(1);
    expect(pointsFor('spinner')).toBe(halfTurns * POINTS.spinner * MULT);
  });

  it('spins over several frames (the plate visibly flips) and does not slow the ball', () => {
    const { world } = cider();
    const toy = toysOf(world).spinners[0]!;
    place(world.ball, spinner.x, spinner.y - 25, 0, 12);
    let before = 0;
    let after = 0;
    for (let i = 0; i < 10 && toy.omega === 0; i++) {
      before = Body.getSpeed(world.ball);
      world.step(NO_CONTROLS);
      after = Body.getSpeed(world.ball);
    }
    expect(toy.omega).toBeGreaterThan(0);
    // Only gravity changed the speed during the crossing frame (a rollover is a sensor too).
    expect(Math.abs(after - before)).toBeLessThan(1);
    const spinFrames = until(world, 200, () => toy.omega === 0);
    expect(spinFrames).toBeGreaterThan(20);
  });

  it('the ball that made the shot reaches onShot, and the sparkle spins it too', () => {
    const seen: [string, Ball | null][] = [];
    const world = new World(0, [...FEATURES, { onShot: (_, kind, __, ball) => seen.push([kind, ball]) }]);
    world.jumpToLevel(CIDER);
    world.game.status = 'playing';
    place(world.ball, spinner.x, spinner.y - 30, 0, 6);
    run(world, 60);
    const spins = seen.filter(([k]) => k === 'spinner' || k === 'spinnerStart');
    expect(spins.length).toBeGreaterThan(1);
    for (const [, ball] of spins) expect(ball).toBe(world.balls[0]);

    const w2 = new World(0, [...FEATURES, { onShot: (_, kind, __, ball) => seen.push([`b-${kind}`, ball]) }]);
    w2.jumpToLevel(CIDER);
    w2.game.status = 'playing';
    bullet(w2, spinner.x, spinner.y + 30, 0, -10);
    run(w2, 60);
    const bulletSpins = seen.filter(([k]) => k === 'b-spinner');
    expect(bulletSpins.length).toBeGreaterThan(0);
    for (const [, ball] of bulletSpins) expect(ball).toBeNull();
  });
});

describe('saucer', () => {
  const dropIn = (_world: World, body: Matter.Body, speed: number) => place(body, saucer.x, saucer.y - 20, 0, speed);

  it('catches a slow ball: held at the centre, still drawn, then kicked out after 900 ms', () => {
    const { world, pointsFor } = cider();
    const ball = world.balls[0]!;
    dropIn(world, ball.body, 2);
    const caughtAfter = until(world, 30, () => ball.state === 'captured');
    expect(caughtAfter).toBeGreaterThan(0);
    const caughtAt = world.time;
    expect(world.shots.saucer?.[saucer.id]).toBe(1);
    expect(pointsFor('saucer')).toBe(POINTS.saucer * MULT);
    expect(world.flashes.has(`saucer:${saucer.id}`)).toBe(true);

    // Held, visible, settled at the centre, and not drained.
    run(world, 20);
    expect(ball.state).toBe('captured');
    expect(ballsDrawnByCore(world)).toContain(ball);
    expect(Math.hypot(ball.body.position.x - saucer.x, ball.body.position.y - saucer.y)).toBeLessThan(0.5);

    const releasedAfter = until(world, 120, () => ball.state === 'live');
    expect(releasedAfter).toBeGreaterThan(0);
    expect(world.time - caughtAt).toBeGreaterThanOrEqual(SAUCER.holdMs);
    expect(world.time - caughtAt).toBeLessThan(SAUCER.holdMs + PHYSICS.stepMs + 1);
    // Kicked out with the kick velocity (one frame of gravity and air later).
    const v = Body.getVelocity(ball.body);
    expect(v.x).toBeCloseTo(saucer.kick.x, 0);
    expect(Math.abs(v.y - saucer.kick.y)).toBeLessThan(1.5);

    // It does not fall straight back in.
    run(world, 90);
    expect(world.shots.saucer?.[saucer.id]).toBe(1);
    expect(Math.hypot(ball.body.position.x - saucer.x, ball.body.position.y - saucer.y)).toBeGreaterThan(saucer.r + 11);
  });

  it('lets a fast ball roll over', () => {
    const { world } = cider();
    const ball = world.balls[0]!;
    place(ball.body, saucer.x, saucer.y - 40, 0, SAUCER.maxSpeed + 2);
    run(world, 20);
    expect(world.shots.saucer).toBeUndefined();
    expect(ball.state).toBe('live');
  });

  it('lets the sparkle pass: no capture, no points', () => {
    const { world, pointsFor } = cider();
    place(world.ball, 300, 600);
    const body = bullet(world, saucer.x, saucer.y - 25, 0, 3);
    let inside = false;
    for (let i = 0; i < 30; i++) {
      world.step(NO_CONTROLS);
      if (Math.hypot(body.position.x - saucer.x, body.position.y - saucer.y) < 5) inside = true;
    }
    expect(inside).toBe(true);
    expect(world.shots.saucer).toBeUndefined();
    expect(pointsFor('saucer')).toBe(0);
  });

  it('extends the ball saver by the hold time', () => {
    const { world } = cider();
    world.ballSaveUntil = world.time + 5000;
    const before = world.ballSaveUntil;
    dropIn(world, world.ball, 2);
    until(world, 30, () => world.balls[0]!.state === 'captured');
    expect(world.ballSaveUntil).toBe(before + SAUCER.holdMs);
  });

  it('works per ball: a second ball at an occupied saucer rolls over, and is caught once it is free', () => {
    const { world } = cider();
    const first = world.balls[0]!;
    dropIn(world, first.body, 2);
    until(world, 30, () => first.state === 'captured');
    const second = world.addBall({ x: saucer.x, y: saucer.y - 20 }, { x: 0, y: 2 });
    run(world, 10);
    expect(second.state).toBe('live');
    expect(world.shots.saucer?.[saucer.id]).toBe(1);
    until(world, 120, () => first.state === 'live');
    // Now the saucer is free again: the second ball is caught on its next visit.
    place(second.body, saucer.x, saucer.y - 20, 0, 2);
    until(world, 30, () => second.state === 'captured');
    expect(second.state).toBe('captured');
    expect(world.shots.saucer?.[saucer.id]).toBe(2);
  });

  it('a drain beside a held ball costs no ball, and the held ball plays on', () => {
    const { world } = cider();
    const held = world.balls[0]!;
    dropIn(world, held.body, 2);
    until(world, 30, () => held.state === 'captured');
    const other = world.addBall({ x: TABLE.centerX, y: 860 });
    const balls = world.game.ballsLeft;
    run(world, 20);
    expect(world.balls).toEqual([held]);
    expect(world.balls).not.toContain(other);
    expect(world.game.ballsLeft).toBe(balls);
    until(world, 120, () => held.state === 'live');
    expect(held.state).toBe('live');
    expect(world.game.status).toBe('playing');
  });

  it('never hangs with the only ball held: it is released and can drain as usual', () => {
    const { world } = cider();
    const ball = world.balls[0]!;
    dropIn(world, ball.body, 2);
    until(world, 30, () => ball.state === 'captured');
    expect(until(world, 120, () => ball.state === 'live')).toBeGreaterThan(0);
    // Drop it straight into the drain: the game goes on to the next ball.
    const balls = world.game.ballsLeft;
    place(ball.body, TABLE.centerX, 860);
    run(world, 30);
    expect(world.game.ballsLeft).toBe(balls - 1);
    expect(world.ballOnPlunger).toBe(true);
  });

  it('a held ball is dropped when another ball leaves through the door; the next table starts clean', () => {
    const { world } = cider();
    const held = world.balls[0]!;
    dropIn(world, held.body, 2);
    until(world, 30, () => held.state === 'captured');
    const runner = world.addBall({ x: 300, y: 300 });
    world.endBall(runner, 'door');
    expect(world.transition).not.toBeNull();
    expect(world.balls.every((b) => b.state === 'parked')).toBe(true);
    run(world, 200);
    expect(world.game.level).toBe(CIDER + 1);
    expect(capturesOf(world)).toEqual([]);
    expect(world.balls).toHaveLength(1);
    expect(world.balls[0]!.state).toBe('live');
  });

  it('capture() is reusable: holds any live ball at a point and releases it through the callback', () => {
    const { world } = cider();
    const ball = world.balls[0]!;
    place(ball.body, 300, 500);
    let released = 0;
    expect(capture(world, ball, { x: 280, y: 480 }, 500, (b) => {
      released += 1;
      Body.setVelocity(b.body, { x: 0, y: -10 });
    })).toBe(true);
    // A held ball cannot be captured twice.
    expect(capture(world, ball, { x: 0, y: 0 }, 500, () => undefined)).toBe(false);
    run(world, 25);
    expect(ball.state).toBe('captured');
    expect(ball.body.position.x).toBeCloseTo(280, 1);
    run(world, 10);
    expect(released).toBe(1);
    expect(ball.state).toBe('live');
  });
});

describe('moving target', () => {
  const moverOf = (world: World) => toysOf(world).movers[0]!;

  it('slides back and forth along its path once per period', () => {
    const [a, b] = moverSpec.path as [Matter.Vector, Matter.Vector];
    expect(moverPosition(moverSpec, 0)).toEqual(a);
    const half = moverPosition(moverSpec, moverSpec.periodMs / 2);
    expect(half.x).toBeCloseTo(b.x, 6);
    expect(half.y).toBeCloseTo(b.y, 6);
    const back = moverPosition(moverSpec, moverSpec.periodMs);
    expect(back.x).toBeCloseTo(a.x, 6);
    const { world } = cider();
    const x0 = moverOf(world).body.position.x;
    run(world, 30);
    expect(moverOf(world).body.position.x).not.toBeCloseTo(x0, 0);
  });

  it('scores 400 once per 300 ms', () => {
    const { world, pointsFor } = cider();
    const m = moverOf(world);
    const hit = toys.hits!.mover!;
    hit(world, world.ball, m.body);
    hit(world, world.ball, m.body);
    expect(pointsFor('mover')).toBe(POINTS.mover * MULT);
    expect(world.flashes.has(m.body.label)).toBe(true);
    run(world, Math.floor(MOVER.immuneMs / PHYSICS.stepMs) - 2);
    hit(world, world.ball, m.body);
    expect(world.shots.mover?.[moverSpec.id]).toBe(1);
    run(world, 3);
    hit(world, world.ball, m.body);
    expect(world.shots.mover?.[moverSpec.id]).toBe(2);
    expect(pointsFor('mover')).toBe(2 * POINTS.mover * MULT);
  });

  it('a ball thrown at it scores while it moves', () => {
    const { world, pointsFor } = cider();
    // Let it get going, then throw the ball up at where it will be.
    run(world, 40);
    const m = moverOf(world);
    const ahead = moverPosition(moverSpec, world.time + 8 * PHYSICS.stepMs);
    place(world.ball, ahead.x, ahead.y + 70, 0, -10);
    let movingAtHit = 0;
    let last = { ...m.body.position };
    for (let i = 0; i < 20 && !world.shots.mover; i++) {
      world.step(NO_CONTROLS);
      movingAtHit = Math.abs(m.body.position.x - last.x);
      last = { ...m.body.position };
    }
    expect(world.shots.mover?.[moverSpec.id]).toBe(1);
    expect(pointsFor('mover')).toBe(POINTS.mover * MULT);
    expect(movingAtHit).toBeGreaterThan(0.5);
  });

  it('pushes a resting ball in its path and never lets it through (one full period)', () => {
    const { world } = cider();
    world.engine.gravity.y = 0;
    const m = moverOf(world);
    const ball = world.ball;
    // At rest on the path, a third of the way along: the target comes and pushes it.
    const [from, to] = moverSpec.path as [{ x: number; y: number }, { x: number; y: number }];
    const x0 = from.x + (to.x - from.x) / 3;
    place(ball, x0, from.y);
    let worst = Infinity;
    let pushed = false;
    const frames = Math.ceil(moverSpec.periodMs / PHYSICS.stepMs) + 20;
    for (let i = 0; i < Math.max(200, frames); i++) {
      world.step(NO_CONTROLS);
      const { x, y } = ball.position;
      // Distance from the ball's centre to the target's rounded outline (negative = inside).
      const r = Math.min(moverSpec.w, moverSpec.h) / 2 - 1;
      const dx = Math.max(0, Math.abs(x - m.body.position.x) - (moverSpec.w / 2 - r));
      const dy = Math.max(0, Math.abs(y - m.body.position.y) - (moverSpec.h / 2 - r));
      worst = Math.min(worst, Math.hypot(dx, dy) - r);
      if (Math.abs(x - x0) > 5) pushed = true;
      expect(x).toBeGreaterThan(TABLE.left);
      expect(x).toBeLessThan(TABLE.laneWallX);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(TABLE.height);
    }
    expect(pushed).toBe(true);
    expect(world.shots.mover?.[moverSpec.id]).toBeGreaterThan(0);
    // Never more than a few px into the target (Matter's contact slop), never through it.
    expect(worst).toBeGreaterThan(PHYSICS.ballRadius - 3);
  });
});
