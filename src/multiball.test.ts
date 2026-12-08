/** Multiball (issue 1c): the pure rules, and the real world stepped with three balls in play. */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { applyDevSettings } from './dev';
import { BULLET, CHARGE_THRESHOLD, MULTIBALL, PHYSICS, PLUNGER, TABLE } from './config';
import { FINAL_LEVEL, LEVELS } from './levels';
import { afterDrain, canStart, createMultiball, inGrace, multiballState, startMultiball } from './multiball';
import { CATEGORY, DOOR } from './table';
import { NO_CONTROLS, TRANSITION_MS, World, type Ball, type Controls, type GameEvent } from './world';

const { Body } = Matter;
const FRAME_MS = PHYSICS.stepMs;

function run(world: World, frames: number, controls: Partial<Controls> = {}, each?: () => void): void {
  for (let i = 0; i < frames; i++) {
    world.step({ ...NO_CONTROLS, ...controls });
    each?.();
  }
}

/** Pull the plunger fully and release. */
function launchBall(world: World): void {
  run(world, 30);
  run(world, 60, { down: true });
  run(world, 1);
}

const live = (world: World) => world.balls.filter((b) => b.state === 'live');
const inPlayfield = (b: Ball) => b.body.position.x < TABLE.laneWallX;

/** A launched game with a multiball running and all three balls out in the playfield. */
function multiballInPlay(level = 0): World {
  const world = new World();
  if (level) world.jumpToLevel(level);
  launchBall(world);
  expect(startMultiball(world)).toBe(true);
  run(world, 150);
  expect(live(world).filter(inPlayfield)).toHaveLength(3);
  return world;
}

/** Skips the grace period of the running multiball. */
function endGrace(world: World): void {
  multiballState(world).startedAt -= MULTIBALL.graceMs;
}

/** Drops `ball` into the drain and steps until it has left play. */
function drain(world: World, ball: Ball): GameEvent[] {
  Body.setPosition(ball.body, { x: TABLE.centerX, y: 860 });
  Body.setVelocity(ball.body, { x: 0, y: 0 });
  const events: GameEvent[] = [];
  for (let i = 0; i < 30 && world.balls.includes(ball) && ball.state !== 'parked'; i++) {
    world.step(NO_CONTROLS);
    events.push(...world.takeEvents());
  }
  return events;
}

/** Holds every ball but `keep` still at the top of the table, out of the way. */
function holdOthers(world: World, keep: Ball): void {
  world.balls.forEach((b, i) => {
    if (b === keep || b.state !== 'live') return;
    Body.setPosition(b.body, { x: 120 + i * 60, y: 330 });
    Body.setVelocity(b.body, { x: 0, y: 0 });
  });
}

describe('multiball rules (pure)', () => {
  it('starts only when none runs, outside a transition, before the game ends', () => {
    const state = createMultiball();
    expect(state).toMatchObject({ active: false, endsWhenBalls: 1 });
    expect(canStart(state, 'playing', false)).toBe(true);
    expect(canStart(state, 'ready', false)).toBe(true);
    expect(canStart(state, 'playing', true)).toBe(false);
    expect(canStart(state, 'gameOver', false)).toBe(false);
    expect(canStart(state, 'won', false)).toBe(false);
    expect(canStart({ ...state, active: true }, 'playing', false)).toBe(false);
  });

  it('re-launches during the grace period, then ends when one ball is left', () => {
    const state = { ...createMultiball(), active: true, startedAt: 1000 };
    expect(inGrace(state, 1000 + MULTIBALL.graceMs - 1)).toBe(true);
    expect(afterDrain(state, 2, 1000 + MULTIBALL.graceMs - 1)).toBe('relaunch');
    expect(afterDrain(state, 3, 2000)).toBe('continue');
    const later = 1000 + MULTIBALL.graceMs;
    expect(inGrace(state, later)).toBe(false);
    expect(afterDrain(state, 2, later)).toBe('continue');
    expect(afterDrain(state, 1, later)).toBe('end');
    expect(afterDrain({ ...state, active: false }, 1, later)).toBe('continue');
  });
});

describe('multiball in the world', () => {
  it('start gives 3 balls within 2 s, entering over the dome, with double points', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const world = new World();
      world.jumpToLevel(level);
      launchBall(world);
      const events: GameEvent[] = [];
      expect(startMultiball(world)).toBe(true);
      events.push(...world.takeEvents());
      expect(events).toContain('multiballStart');
      expect(world.multiballActive).toBe(true);
      expect(world.multipliers.get('multiball')).toBe(2);
      let frames = 0;
      while (live(world).length < 3 && frames < 120) {
        run(world, 1);
        frames++;
      }
      expect(frames * FRAME_MS, `level ${level + 1}`).toBeLessThanOrEqual(2000);
      // Every ball makes it over the dome into the playfield.
      const reached = new Set<Ball>();
      run(world, 120, {}, () => {
        for (const b of live(world)) if (b.body.position.x < TABLE.laneWallX - 100) reached.add(b);
      });
      expect(reached.size, `level ${level + 1}`).toBe(3);
    }
  });

  it('the extra balls launch one after another, about 600 ms apart', () => {
    const world = new World();
    launchBall(world);
    startMultiball(world);
    const launchedAt: number[] = [];
    run(world, 120, {}, () => {
      if (live(world).length > launchedAt.length + 1) launchedAt.push(world.time);
    });
    expect(launchedAt).toHaveLength(2);
    expect(launchedAt[1]! - launchedAt[0]!).toBeGreaterThanOrEqual(MULTIBALL.launchGapMs);
    expect(launchedAt[1]! - launchedAt[0]!).toBeLessThan(MULTIBALL.launchGapMs + 2 * FRAME_MS);
  });

  it('starting twice gives one multiball; it does nothing in a transition or after the game', () => {
    const world = new World();
    launchBall(world);
    expect(startMultiball(world)).toBe(true);
    expect(startMultiball(world)).toBe(false);
    run(world, 150);
    expect(world.balls).toHaveLength(3);

    const moving = new World();
    moving.transition = { toLevel: 1, untilMs: Infinity };
    expect(startMultiball(moving)).toBe(false);
    for (const status of ['gameOver', 'won'] as const) {
      const over = new World();
      over.game.status = status;
      expect(startMultiball(over)).toBe(false);
      expect(over.balls).toHaveLength(1);
      expect(over.multiballActive).toBe(false);
    }
  });

  it('a player ball resting on the plunger does not block the auto-launch', () => {
    const world = new World();
    expect(world.ballOnPlunger).toBe(true);
    startMultiball(world);
    run(world, 120);
    expect(world.ballOnPlunger).toBe(true);
    expect(world.balls.filter((b) => b.state === 'live' && inPlayfield(b))).toHaveLength(2);
  });

  it('draining one of three keeps ballsLeft, status and the ball saver', () => {
    const world = multiballInPlay();
    endGrace(world);
    world.ballSaveUntil = world.time + 5000;
    const events = drain(world, world.balls[1]!);
    expect(world.balls).toHaveLength(2);
    expect(world.game).toMatchObject({ status: 'playing', ballsLeft: 3 });
    expect(world.ballSaves).toBe(0);
    expect(events).not.toContain('drain');
    expect(world.multiballActive).toBe(true);
  });

  it('draining down to one ends multiball; that ball then plays by the normal rules', () => {
    const world = multiballInPlay();
    endGrace(world);
    world.ballSaveUntil = 0;
    drain(world, world.balls[2]!);
    const events = drain(world, world.balls[1]!);
    expect(events).toContain('multiballEnd');
    expect(world.multiballActive).toBe(false);
    expect(world.multipliers.has('multiball')).toBe(false);
    expect(world.balls).toHaveLength(1);
    expect(world.game).toMatchObject({ status: 'playing', ballsLeft: 3 });

    // The last ball draining costs a ball as usual.
    const last = drain(world, world.balls[0]!);
    expect(last).toContain('drain');
    expect(world.game).toMatchObject({ status: 'ready', ballsLeft: 2 });
    expect(world.ballOnPlunger).toBe(true);
  });

  it('after the multiball the ball saver catches the last ball if it is still on', () => {
    const world = multiballInPlay();
    endGrace(world);
    drain(world, world.balls[2]!);
    drain(world, world.balls[1]!);
    world.ballSaveUntil = world.time + 5000;
    const events = drain(world, world.balls[0]!);
    expect(events).toContain('ballSaved');
    expect(world.game.ballsLeft).toBe(3);
  });

  it('in the grace period a drained ball is re-launched for free, never more than 3', () => {
    const world = multiballInPlay();
    expect(inGrace(multiballState(world), world.time)).toBe(true);
    drain(world, world.balls[0]!);
    drain(world, world.balls[0]!);
    expect(world.balls.length).toBeLessThanOrEqual(3);
    run(world, 150, {}, () => expect(world.balls.length).toBeLessThanOrEqual(3));
    expect(live(world).filter(inPlayfield)).toHaveLength(3);
    expect(world.game).toMatchObject({ status: 'playing', ballsLeft: 3 });
    expect(world.multiballActive).toBe(true);
  });

  it('a drain at the end of the grace period is still replaced, even when no live ball is left', () => {
    const world = multiballInPlay();
    for (const ball of [...world.balls]) drain(world, ball);
    // Each drain put a fresh ball on the plunger, so no ball was lost.
    expect(world.game.ballsLeft).toBe(3);
    expect(world.balls.filter((b) => b.state !== 'parked')).toHaveLength(3);
    run(world, 150);
    expect(live(world)).toHaveLength(3);
  });

  it('points are doubled only while a multiball runs', () => {
    const world = new World();
    launchBall(world);
    const bumper = () => {
      const before = world.game.score;
      world.score('bumper');
      return world.game.score - before;
    };
    const base = bumper();
    startMultiball(world);
    expect(bumper()).toBe(base * 2);
    run(world, 150);
    endGrace(world);
    drain(world, world.balls[2]!);
    drain(world, world.balls[1]!);
    expect(bumper()).toBe(base);
  });

  it('game over is impossible while two or more balls remain', () => {
    const world = multiballInPlay();
    endGrace(world);
    world.game.ballsLeft = 1;
    world.ballSaveUntil = 0;
    drain(world, world.balls[0]!);
    expect(world.game.status).toBe('playing');
    drain(world, world.balls[0]!);
    expect(world.game.status).toBe('playing');
    drain(world, world.balls[0]!);
    expect(world.game.status).toBe('gameOver');
  });

  it('the first ball through the open door advances; the others are removed and multiball ends', () => {
    const world = multiballInPlay();
    world.forceDoorOpen();
    const through = world.balls[2]!;
    through.flipped = true;
    holdOthers(world, through);
    Body.setPosition(through.body, { x: DOOR.x, y: 70 });
    Body.setVelocity(through.body, { x: 0, y: -14 });
    run(world, 20);
    expect(world.transition).toMatchObject({ toLevel: 1 });
    expect(world.balls).toEqual([through]);
    expect(world.multiballActive).toBe(false);
    run(world, Math.ceil(TRANSITION_MS / FRAME_MS) + 1);
    expect(world.game).toMatchObject({ level: 1, ballsLeft: 4, status: 'ready' });
    expect(world.balls).toHaveLength(1);
    expect(world.multipliers.size).toBe(0);
    expect(multiballState(world)).toMatchObject({ active: false, waiting: [] });
  });

  it('a door entry while extra balls still wait on the plunger removes them too', () => {
    const world = new World();
    launchBall(world);
    world.forceDoorOpen();
    startMultiball(world);
    world.ballFlipped = true;
    Body.setPosition(world.ball, { x: DOOR.x, y: 70 });
    Body.setVelocity(world.ball, { x: 0, y: -14 });
    run(world, 20);
    expect(world.transition).not.toBeNull();
    expect(world.balls).toHaveLength(1);
    run(world, 60);
    expect(world.balls).toHaveLength(1);
  });

  it('final level: any flipped ball hitting the star wins', () => {
    const world = multiballInPlay(FINAL_LEVEL);
    world.forceDoorOpen();
    expect(world.finalTarget).not.toBeNull();
    const { x, y } = DOOR.finalTarget;
    const hitter = world.balls[1]!;
    hitter.flipped = false;
    holdOthers(world, hitter);
    // Not flipped yet: it just bounces off.
    Body.setPosition(hitter.body, { x, y: y + 60 });
    Body.setVelocity(hitter.body, { x: 0, y: -12 });
    run(world, 15);
    expect(world.game.status).toBe('playing');
    hitter.flipped = true;
    holdOthers(world, hitter);
    Body.setPosition(hitter.body, { x, y: y + 60 });
    Body.setVelocity(hitter.body, { x: 0, y: -12 });
    run(world, 15);
    expect(world.game.status).toBe('won');
    expect(world.balls).toEqual([hitter]);
    expect(world.multiballActive).toBe(false);
  });

  it('the gate closes behind each ball and the door pulls each flipped ball', () => {
    const world = multiballInPlay();
    for (const b of world.balls) expect(b.body.collisionFilter.mask! & CATEGORY.GATE).toBe(CATEGORY.GATE);
    world.forceDoorOpen();
    const pulled = world.balls[2]!;
    pulled.flipped = true;
    for (let i = 0; i < 90 && !world.transition; i++) {
      holdOthers(world, pulled);
      if (i === 0) {
        Body.setPosition(pulled.body, { x: DOOR.x - 60, y: 200 });
        Body.setVelocity(pulled.body, { x: 0, y: -4 });
      }
      run(world, 1);
    }
    expect(world.transition).not.toBeNull();
    expect(world.balls).toEqual([pulled]);
  });

  it('magic: aiming freezes every ball, the sparkle pushes any ball, and any ball fills the meter', () => {
    const world = multiballInPlay();
    world.charge.value = CHARGE_THRESHOLD;
    run(world, 1, { space: true, spacePressed: true });
    expect(world.aim.active).toBe(true);
    const before = world.balls.map((b) => ({ ...b.body.position }));
    run(world, 30, { space: true });
    expect(world.balls.map((b) => ({ ...b.body.position }))).toEqual(before);
    run(world, 1);
    expect(world.bullets).toHaveLength(1);

    // The sparkle pushes the third ball.
    const target = world.balls[2]!;
    holdOthers(world, target);
    // Open table above the flippers.
    Body.setPosition(target.body, { x: BULLET.spawnX, y: 620 });
    Body.setVelocity(target.body, { x: 0, y: 0 });
    const bullet = world.bullets[0]!.body;
    Body.setPosition(bullet, { x: BULLET.spawnX, y: 620 + 40 });
    Body.setVelocity(bullet, { x: 0, y: -BULLET.speed });
    run(world, 4);
    expect(target.body.velocity.y).toBeLessThan(-2);

    // An extra ball hitting a bumper fills the meter.
    const filler = new World();
    launchBall(filler);
    startMultiball(filler);
    run(filler, 150);
    filler.charge.value = 0;
    const ball = filler.balls[2]!;
    const bumper = filler.table.bumpers[0]!;
    holdOthers(filler, ball);
    Body.setPosition(ball.body, { x: bumper.x, y: bumper.y - bumper.r - 15 });
    Body.setVelocity(ball.body, { x: 0, y: 3 });
    run(filler, 8);
    expect(filler.shots.bumper?.['0']).toBeGreaterThanOrEqual(1);
    expect(filler.charge.value).toBeGreaterThan(0);
  });

  it('balls in the playfield hit each other instead of passing through', () => {
    const world = multiballInPlay();
    const [a, b, c] = world.balls as [Ball, Ball, Ball];
    Body.setPosition(c.body, { x: 120, y: 330 });
    // Head on, in the open table above the flippers.
    Body.setPosition(a.body, { x: 200, y: 600 });
    Body.setPosition(b.body, { x: 355, y: 600 });
    Body.setVelocity(a.body, { x: 10, y: 0 });
    Body.setVelocity(b.body, { x: -10, y: 0 });
    let closest = Infinity;
    let bounced = false;
    run(world, 15, {}, () => {
      closest = Math.min(closest, Math.hypot(a.body.position.x - b.body.position.x, a.body.position.y - b.body.position.y));
      if (a.body.velocity.x < 0 && b.body.velocity.x > 0) bounced = true;
    });
    expect(a.body.position.x).toBeLessThan(b.body.position.x);
    expect(bounced).toBe(true);
    expect(closest).toBeGreaterThan(2 * PHYSICS.ballRadius - 3);
    // A ball waiting on the plunger does not collide with anything.
    const waiting = new World();
    startMultiball(waiting);
    const held = waiting.balls.find((x) => x.state === 'captured')!;
    run(waiting, 1);
    expect(held.body.collisionFilter.mask! & CATEGORY.BALL).toBe(0);
  });

  it('?multiball=1 starts one right after the first launch', () => {
    const world = new World();
    applyDevSettings(world, '?multiball=1');
    run(world, 60);
    expect(world.multiballActive).toBe(false);
    launchBall(world);
    run(world, 5);
    expect(world.multiballActive).toBe(true);
    run(world, 150);
    expect(live(world)).toHaveLength(3);
  });

  it('soak: three balls, 3 minutes per table, bot flipping: no throw, at most 3 balls, all on the table, none stuck', () => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const minutes = 3;
    const report: string[] = [];
    for (let level = 0; level < LEVELS.length; level++) {
      const world = new World();
      world.jumpToLevel(level);
      const bot = { pull: 0, hold: { left: 0, right: 0 }, cool: { left: 0, right: 0 } };
      /** Per ball: where it was last seen moving, and when. */
      const anchors = new Map<Ball, { x: number; y: number; at: number }>();
      let starts = 0;
      let drains = 0;
      let minGap = Infinity;
      for (let frame = 0; frame < minutes * 60 * 60; frame++) {
        // Keep the game going on this table with the door shut.
        world.game.levelScore = 0;
        world.game.ballsLeft = 3;
        if (world.game.status === 'gameOver') world.game.status = 'ready';
        if (!world.multiballActive && world.game.status === 'playing' && startMultiball(world)) starts++;

        const c: Controls = { ...NO_CONTROLS };
        const onPlunger = world.balls.some(
          (b) => b.state === 'live' && b.body.position.x > TABLE.laneWallX && b.body.position.y > PLUNGER.restY - 40 && Math.abs(b.body.velocity.y) < 0.5,
        );
        if (onPlunger) {
          if (bot.pull === 0) bot.pull = 20 + Math.floor(rnd() * 40);
          bot.pull--;
          c.down = bot.pull > 0;
        }
        for (const side of ['left', 'right'] as const) {
          if (bot.hold[side] > 0) {
            bot.hold[side]--;
            c[side] = true;
            if (bot.hold[side] === 0) bot.cool[side] = 18;
            continue;
          }
          if (bot.cool[side] > 0) {
            bot.cool[side]--;
            continue;
          }
          const near = live(world).some(({ body }) => {
            const { x, y } = body.position;
            return (side === 'left') === x < TABLE.centerX && y > 735 + rnd() * 30 && y < 815 && body.velocity.y > -2;
          });
          if (near) {
            bot.hold[side] = 10;
            c[side] = true;
          }
        }

        const before = [...world.balls];
        world.step(c);
        world.takeEvents();
        // Drained balls (removed while others stay, or lost).
        drains += before.filter((b) => !world.balls.includes(b)).length;

        expect(world.balls.length).toBeLessThanOrEqual(3);
        const onTable = world.balls.filter((b) => b.state !== 'parked');
        for (const b of onTable) {
          const { x, y } = b.body.position;
          const where = `level ${level + 1} frame ${frame}: ${x.toFixed(1)}, ${y.toFixed(1)}`;
          expect(x, where).toBeGreaterThan(TABLE.left - 5);
          expect(x, where).toBeLessThan(TABLE.right + 5);
          expect(y, where).toBeGreaterThan(0);
          expect(y, where).toBeLessThan(TABLE.height + 40);
        }
        const field = onTable.filter((b) => b.state === 'live' && inPlayfield(b));
        for (let i = 0; i < field.length; i++) {
          for (let j = i + 1; j < field.length; j++) {
            // A ball on a rail passes over one on the playfield (issue 2a put rails on every table).
            if (field[i]!.layer !== field[j]!.layer) continue;
            const pi = field[i]!.body.position;
            const pj = field[j]!.body.position;
            minGap = Math.min(minGap, Math.hypot(pi.x - pj.x, pi.y - pj.y));
          }
        }
        // Stuck: a live ball (not on the plunger) that stays within 20 px for 10 s.
        for (const b of live(world)) {
          const { x, y } = b.body.position;
          const anchor = anchors.get(b);
          if (!anchor || Math.hypot(x - anchor.x, y - anchor.y) > 20 || (x > TABLE.laneWallX && y > PLUNGER.restY - 40)) {
            anchors.set(b, { x, y, at: world.time });
          } else {
            expect(world.time - anchor.at, `level ${level + 1}: ball stuck at ${x.toFixed(0)}, ${y.toFixed(0)}`).toBeLessThan(10000);
          }
        }
        for (const b of anchors.keys()) if (!world.balls.includes(b)) anchors.delete(b);
      }
      expect(starts, `level ${level + 1}`).toBeGreaterThan(1);
      // Balls touch, but never sink deep into each other.
      expect(minGap, `level ${level + 1}`).toBeGreaterThan(PHYSICS.ballRadius);
      report.push(`L${level + 1} multiballs=${starts} drains=${drains} min-gap=${minGap.toFixed(1)}`);
    }
    console.log(report.join('\n'));
  }, 240000);
});
