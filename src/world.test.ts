/** Headless physics checks of the whole simulation. */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { BALL_BONUS, BALL_SAVE_MS, BULLET, CHARGE_THRESHOLD, POINTS, TABLE, WIN_BONUS } from './config';
import { setDifficulty, togglePause } from './game-state';
import { FINAL_LEVEL, LEVELS, targetFor } from './levels';
import { ballsDrawnByCore } from './render/hooks';
import { CATEGORY, DOOR } from './table';
import { NO_CONTROLS, TRANSITION_MS, World, type Ball, type Controls, type GameEvent } from './world';
import { MISSION_SETS } from './mission-sets';
import { currentMission } from './missions';
import { missionPlay, startOnMission } from './missions-feature';
import { multiballState, startMultiball } from './multiball';

const { Body } = Matter;

function run(world: World, frames: number, controls: Partial<Controls> = {}, each?: () => void): void {
  for (let i = 0; i < frames; i++) {
    world.step({ ...NO_CONTROLS, ...controls });
    each?.();
  }
}

/** Pull the plunger for `frames` frames and release. */
function launchBall(world: World, frames: number): void {
  run(world, 30);
  run(world, frames, { down: true });
  run(world, 1);
}

function placeBall(world: World, x: number, y: number, vx = 0, vy = 0): void {
  Body.setPosition(world.ball, { x, y });
  Body.setVelocity(world.ball, { x: vx, y: vy });
}

function fire(world: World, aimFrames = 0, direction: Partial<Controls> = {}): void {
  world.charge.value = CHARGE_THRESHOLD;
  run(world, 1, { space: true, spacePressed: true });
  run(world, aimFrames, { space: true, ...direction });
  run(world, 1);
}

describe('world', () => {
  it('a full-power launch reaches the playfield and the gate closes behind it', () => {
    const world = new World();
    launchBall(world, 60);
    expect(world.game.status).toBe('playing');
    let minX = Infinity;
    run(world, 180, {}, () => (minX = Math.min(minX, world.ball.position.x)));
    expect(minX).toBeLessThan(TABLE.laneWallX - 100);
  });

  it('with no input every launched ball drains or returns to the plunger, staying on the table', () => {
    for (let pull = 1; pull <= 60; pull += 1) {
      const world = new World();
      launchBall(world, pull);
      let settled = false;
      for (let i = 0; i < 60 * 60 && !settled; i++) {
        run(world, 1);
        // A drain with a ball bonus parks the ball off the table while the count-up holds the
        // serve (issue 1d): that drain is the end of this launch.
        if (world.game.ballsLeft < 3) {
          settled = true;
          break;
        }
        const { x, y } = world.ball.position;
        expect(x, `pull ${pull}`).toBeGreaterThan(TABLE.left - 5);
        expect(x, `pull ${pull}`).toBeLessThan(TABLE.right + 5);
        expect(y, `pull ${pull}`).toBeGreaterThan(0);
        settled = world.game.ballsLeft < 3 || (i > 120 && world.ballOnPlunger);
      }
      expect(settled, `pull ${pull} stuck at ${JSON.stringify(world.ball.position)}`).toBe(true);
    }
  }, 60000);

  it('three drains end the game and restart begins a new one', () => {
    const world = new World();
    for (let i = 0; i < 3; i++) {
      placeBall(world, TABLE.centerX, 860);
      world.game.status = 'playing';
      run(world, 30);
    }
    expect(world.game.status).toBe('gameOver');
    run(world, 60);
    expect(world.game.ballsLeft).toBe(0);
    world.restart();
    expect(world.game).toMatchObject({ status: 'ready', ballsLeft: 3, score: 0 });
    expect(world.ballOnPlunger).toBe(true);
  });

  it('a flipper sends a ball resting on it up the table', () => {
    for (const [x, side] of [[210, 'left'], [345, 'right']] as const) {
      const world = new World();
      placeBall(world, x, 795);
      run(world, 12);
      let minY = Infinity;
      run(world, 40, { [side]: true }, () => (minY = Math.min(minY, world.ball.position.y)));
      expect(minY, side).toBeLessThan(500);
    }
  });

  it('a fast falling ball does not tunnel through a flipper', () => {
    for (let x = 185; x <= 235; x += 5) {
      const world = new World();
      placeBall(world, x, 700, 0, 28);
      let below = false;
      run(world, 8, {}, () => {
        const p = world.ball.position;
        // Flipper surface line from pivot (160, 800) downwards at 28°.
        if (p.x > 165 && p.x < 245 && p.y > 800 + (p.x - 160) * Math.tan((28 * Math.PI) / 180) + 6) below = true;
      });
      expect(below, `x=${x}`).toBe(false);
    }
  });

  it('fires one bullet on Space release and empties the meter', () => {
    const world = new World();
    world.charge.value = CHARGE_THRESHOLD;
    run(world, 1, { space: true, spacePressed: true });
    run(world, 10, { space: true, right: true });
    expect(world.aim.active).toBe(true);
    expect(world.bullets).toHaveLength(0);
    expect(world.right.angle).toBeCloseTo(world.right.rest);
    run(world, 1);
    expect(world.bullets).toHaveLength(1);
    expect(world.charge.value).toBeLessThan(CHARGE_THRESHOLD);
    expect(world.bullets[0]!.body.velocity.x).toBeGreaterThan(0);
  });

  it('freezes the game while aiming; releasing Space fires and play resumes', () => {
    const world = new World();
    world.game.status = 'playing';
    placeBall(world, 300, 400, 3, 2);
    world.charge.value = CHARGE_THRESHOLD;
    run(world, 1, { space: true, spacePressed: true });
    const ball = { ...world.ball.position };
    const time = world.time;
    run(world, 40, { space: true, left: true, down: true });
    expect(world.aim.active).toBe(true);
    expect(world.ball.position).toEqual(ball);
    expect(world.time).toBe(time);
    expect(world.aim.angle).toBeLessThan(0);
    expect(world.plungerPower).toBe(0);
    run(world, 1);
    expect(world.bullets).toHaveLength(1);
    expect(world.time).toBeGreaterThan(time);
    expect(world.ball.position).not.toEqual(ball);
  });

  it('allows one shot at a time: no second shot and no charging while a sparkle flies', () => {
    const world = new World();
    world.game.status = 'playing';
    fire(world);
    expect(world.bullets).toHaveLength(1);
    // Even a full meter can't fire while the first sparkle is on the table.
    world.charge.value = CHARGE_THRESHOLD;
    expect(world.canFire).toBe(false);
    run(world, 1, { space: true, spacePressed: true });
    expect(world.aim.active).toBe(false);
    run(world, 1);
    expect(world.bullets).toHaveLength(1);

    // Ball hits while the sparkle flies don't fill the meter.
    world.charge.value = 0;
    const bumper = world.table.bumpers[0]!;
    placeBall(world, bumper.x, bumper.y - bumper.r - 15, 0, 3);
    run(world, 20);
    expect(world.game.score).toBeGreaterThan(0);
    expect(world.charge.value).toBe(0);
  });

  it('every level starts with an empty meter', () => {
    const world = new World();
    world.charge.value = CHARGE_THRESHOLD;
    world.jumpToLevel(2);
    expect(world.charge.value).toBe(0);
  });

  it('ignores Space when the meter is not full', () => {
    const world = new World();
    run(world, 1, { space: true, spacePressed: true });
    run(world, 5, { space: true, left: true });
    expect(world.aim.active).toBe(false);
    expect(world.left.angle).toBeLessThan(world.left.rest);
    run(world, 1);
    expect(world.bullets).toHaveLength(0);
  });

  it('bullets leave via the drain without costing a ball or filling the meter', () => {
    for (let aimFrames = 0; aimFrames <= 45; aimFrames += 3) {
      for (const direction of [{ left: true }, { right: true }]) {
        const world = new World();
        fire(world, aimFrames, direction);
        run(world, 60 * 13);
        expect(world.bullets).toHaveLength(0);
        expect(world.game.ballsLeft).toBe(3);
        expect(world.charge.value).toBe(0);
      }
    }
  }, 60000);

  it('a bullet passes through a paddle', () => {
    const world = new World();
    fire(world);
    const body = world.bullets[0]!.body;
    Body.setPosition(body, { x: 200, y: 780 });
    Body.setVelocity(body, { x: 0, y: 8 });
    run(world, 8);
    expect(body.position.y).toBeGreaterThan(830);
    expect(body.position.x).toBeCloseTo(200, 0);
  });

  it('a bullet scores on a bumper without charging', () => {
    const world = new World();
    fire(world);
    run(world, 60);
    expect(world.game.score).toBeGreaterThan(0);
    expect(world.charge.value).toBe(0);
  });

  it('a bullet pushes the ball, scoring nothing', () => {
    const world = new World();
    world.game.status = 'playing';
    placeBall(world, BULLET.spawnX, 700);
    fire(world);
    run(world, 10);
    expect(world.ball.position.y).toBeLessThan(690);
    expect(world.game.score).toBe(0);
  });

  it('dropping every target awards the bonus and then resets the row', () => {
    const world = new World();
    world.game.status = 'playing';
    for (const t of world.table.targets.filter((x) => x.bank === 0)) {
      placeBall(world, t.x + 6, t.y - 17, -2, 5);
      run(world, 3);
    }
    const n = world.table.bankSizes[0]!;
    expect(world.banks[0]!.down).toEqual(new Array(n).fill(true));
    expect(world.game.score).toBe(n * 250 + 1000);
    placeBall(world, TABLE.centerX, 600);
    run(world, 45);
    expect(world.banks[0]!.down).toEqual(new Array(n).fill(false));
  });

  it('does not move while paused', () => {
    const world = new World();
    launchBall(world, 40);
    togglePause(world.game);
    const before = { ...world.ball.position };
    run(world, 30, { left: true });
    expect(world.ball.position).toEqual(before);
    expect(world.left.angle).toBe(world.left.rest);
  });

  it('a hard launch is not sent straight down the left outlane', () => {
    for (let pull = 40; pull <= 60; pull += 2) {
      const world = new World();
      launchBall(world, pull);
      run(world, 60 * 3);
      expect(world.game.ballsLeft, `pull ${pull}`).toBe(3);
      expect(world.ballSaves, `pull ${pull}`).toBe(0);
    }
  });

  describe('ball saver', () => {
    const drainNow = (world: World) => {
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
    };

    it('a ball that drains soon after its launch is served again without losing a ball', () => {
      const world = new World();
      launchBall(world, 60);
      run(world, 120);
      expect(world.ballSaveActive).toBe(true);
      const events: GameEvent[] = [];
      placeBall(world, TABLE.centerX, 860);
      run(world, 30, {}, () => events.push(...world.takeEvents()));
      expect(events).toContain('ballSaved');
      expect(events).not.toContain('drain');
      expect(world.game).toMatchObject({ status: 'ready', ballsLeft: 3 });
      expect(world.ballSaves).toBe(1);
      expect(world.ballOnPlunger).toBe(true);
    });

    it('saves a ball only once; the next ball gets a new saver', () => {
      const world = new World();
      launchBall(world, 60);
      run(world, 120);
      drainNow(world);
      expect(world.game.ballsLeft).toBe(3);
      launchBall(world, 60);
      run(world, 120);
      expect(world.ballSaveActive).toBe(false);
      drainNow(world);
      expect(world.game.ballsLeft).toBe(2);
      launchBall(world, 60);
      expect(world.ballSaveActive).toBe(true);
    });

    it('runs out', () => {
      const world = new World();
      launchBall(world, 60);
      run(world, Math.ceil(BALL_SAVE_MS / (1000 / 60)) + 1, { left: true, right: true });
      expect(world.ballSaveActive).toBe(false);
      world.game.status = 'playing';
      drainNow(world);
      expect(world.ballSaves).toBe(0);
    });
  });

  it('the slingshots do not ping-pong the ball between each other', () => {
    const world = new World();
    world.game.status = 'playing';
    placeBall(world, 150, 660, -4, 0);
    let kicks = 0;
    run(world, 60 * 10, {}, () => (kicks += world.takeEvents().filter((e) => e === 'slingshot').length));
    expect(kicks).toBeLessThan(10);
  });

  describe('levels and the door', () => {
    /** Puts the level one bumper hit short of its target and drops the ball onto bumper 0. */
    const openDoor = (world: World): GameEvent[] => {
      world.game.status = 'playing';
      world.game.levelScore = targetFor(LEVELS[world.game.level]!, 'normal') - 1;
      const bumper = world.table.bumpers[0]!;
      placeBall(world, bumper.x, bumper.y - bumper.r - 15, 0, 3);
      const events: GameEvent[] = [];
      run(world, 20, {}, () => events.push(...world.takeEvents()));
      return events;
    };

    /** Sends the ball straight up into the door from just below it. */
    const shootAtDoor = (world: World) => placeBall(world, DOOR.x, 70, 0, -14);

    it.each([
      ['easy', 5000],
      ['normal', 12000],
      ['hard', 18000],
    ] as const)('issue 2b: on %s the level 1 door opens at exactly %i level points, as on commit e5d8377 for Easy', (difficulty, target) => {
      const world = new World();
      expect(setDifficulty(world.game, difficulty, 0)).toBe(true);
      world.game.status = 'playing';
      world.scorePoints(target - 1);
      expect(world.game.doorOpen).toBe(false);
      expect(world.doorPassable).toBe(false);
      expect(world.takeEvents()).not.toContain('doorOpen');
      world.scorePoints(1);
      expect(world.game.levelScore).toBe(target);
      expect(world.game.doorOpen).toBe(true);
      expect(world.doorPassable).toBe(true);
      expect(world.takeEvents()).toContain('doorOpen');
    });

    it('issue 2b: restart keeps the difficulty, or takes a new one with its best score', () => {
      const world = new World(0);
      setDifficulty(world.game, 'hard', 50);
      world.game.status = 'gameOver';
      world.restart();
      expect(world.game).toMatchObject({ difficulty: 'hard', highScore: 50, status: 'ready' });
      world.game.status = 'won';
      world.restart('easy', 9);
      expect(world.game).toMatchObject({ difficulty: 'easy', highScore: 9, bestBefore: 9, level: 0 });
    });

    it('the closed door blocks the ball', () => {
      const world = new World();
      world.game.status = 'playing';
      shootAtDoor(world);
      let minY = Infinity;
      run(world, 30, {}, () => (minY = Math.min(minY, world.ball.position.y)));
      expect(minY).toBeGreaterThan(DOOR.y);
      expect(world.transition).toBeNull();
      expect(world.game.level).toBe(0);
    });

    it('reaching the target opens the door and the ball through it loads the next level', () => {
      const world = new World();
      world.game.score = 1234;
      expect(openDoor(world)).toContain('doorOpen');
      expect(world.game.doorOpen).toBe(true);
      expect(world.doorPassable).toBe(true);
      const table = world.table;
      const score = world.game.score;

      shootAtDoor(world);
      const events: GameEvent[] = [];
      run(world, 20, {}, () => events.push(...world.takeEvents()));
      expect(events).toContain('levelUp');
      expect(world.transition).toMatchObject({ toLevel: 1 });
      expect(world.ball.isStatic).toBe(true);

      run(world, Math.ceil(TRANSITION_MS / (1000 / 60)) + 1);
      expect(world.transition).toBeNull();
      expect(world.table).not.toBe(table);
      // Plus the ball bonus (issue 1d) for the one bumper hit that opened the door, at level 1's ×1.
      expect(world.game).toMatchObject({ level: 1, levelScore: 0, doorOpen: false, status: 'ready', score: score + BALL_BONUS.bumper, ballsLeft: 4 });
      expect(world.ballOnPlunger).toBe(true);
      expect(world.doorPassable).toBe(false);
    });

    it('ignores controls during the transition', () => {
      const world = new World();
      openDoor(world);
      shootAtDoor(world);
      run(world, 20);
      expect(world.transition).not.toBeNull();
      world.charge.value = CHARGE_THRESHOLD;
      run(world, 1, { space: true, spacePressed: true, left: true });
      expect(world.aim.active).toBe(false);
      expect(world.left.angle).toBeCloseTo(world.left.rest);
    });

    it('the open door pulls in a flipped ball, but not one fresh off the plunger', () => {
      for (const flipped of [false, true]) {
        const world = new World();
        world.game.status = 'playing';
        world.forceDoorOpen();
        world.ballFlipped = flipped;
        placeBall(world, DOOR.x - 60, 200, 0, -4);
        run(world, 90);
        expect(world.transition !== null, `flipped ${flipped}`).toBe(flipped);
      }
    });

    it('touching a flipper marks the ball as flipped; a new ball starts unflipped', () => {
      const world = new World();
      world.game.status = 'playing';
      expect(world.ballFlipped).toBe(false);
      placeBall(world, 210, 760);
      run(world, 20);
      expect(world.ballFlipped).toBe(true);
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.ballsLeft).toBe(2);
      expect(world.ballFlipped).toBe(false);
    });

    it('a bullet cannot pass the open door', () => {
      const world = new World();
      openDoor(world);
      world.charge.value = CHARGE_THRESHOLD;
      fire(world);
      const bullet = world.bullets[0]!.body;
      Body.setPosition(bullet, { x: DOOR.x, y: 70 });
      Body.setVelocity(bullet, { x: 0, y: -14 });
      let minY = Infinity;
      run(world, 20, {}, () => (minY = Math.min(minY, bullet.position.y)));
      expect(minY).toBeGreaterThan(DOOR.y);
      expect(world.transition).toBeNull();
    });

    it('a new ball after a drain can still use the open door', () => {
      const world = new World();
      openDoor(world);
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.ballsLeft).toBe(2);
      expect(world.doorPassable).toBe(true);
    });

    it('the final level shows a final target instead of a door; only the ball can hit it', () => {
      const world = new World();
      world.jumpToLevel(FINAL_LEVEL);
      expect(world.game.level).toBe(FINAL_LEVEL);
      expect(world.finalTarget).toBeNull();
      expect(openDoor(world)).toContain('doorOpen');
      expect(world.finalTarget).not.toBeNull();
      expect(world.doorPassable).toBe(false);

      const { x, y } = DOOR.finalTarget;
      world.charge.value = CHARGE_THRESHOLD;
      fire(world);
      const bullet = world.bullets[0]!.body;
      Body.setPosition(bullet, { x, y: y + 60 });
      Body.setVelocity(bullet, { x: 0, y: -12 });
      run(world, 15);
      expect(world.game.status).toBe('playing');

      // Straight off the plunger (never flipped) it just bounces off.
      placeBall(world, x, y + 60, 0, -12);
      run(world, 15);
      expect(world.game.status).toBe('playing');

      world.ballFlipped = true;
      placeBall(world, x, y + 60, 0, -12);
      const events: GameEvent[] = [];
      run(world, 15, {}, () => events.push(...world.takeEvents()));
      expect(events).toContain('victory');
      expect(world.game.status).toBe('won');
      expect(world.bullets).toHaveLength(0);

      // Frozen until restart.
      const score = world.game.score;
      run(world, 60, { down: true, left: true });
      expect(world.game.score).toBe(score);

      world.restart();
      expect(world.game).toMatchObject({ status: 'ready', level: 0, score: 0, ballsLeft: 3, doorOpen: false });
      expect(world.finalTarget).toBeNull();
      expect(world.ballOnPlunger).toBe(true);
    });
  });

  describe('several balls', () => {
    /** A world in play with a second ball resting in the open table. */
    const twoBalls = () => {
      const world = new World();
      world.game.status = 'playing';
      placeBall(world, TABLE.centerX, 500);
      const second = world.addBall({ x: TABLE.centerX - 60, y: 500 });
      return { world, second };
    };

    it('a second ball added with addBall collides and scores', () => {
      const world = new World();
      world.game.status = 'playing';
      const bumper = world.table.bumpers[0]!;
      const second = world.addBall({ x: bumper.x, y: bumper.y - bumper.r - 15 }, { x: 0, y: 3 });
      expect(world.balls).toHaveLength(2);
      expect(world.ballOf(second.body)).toBe(second);
      let maxY = -Infinity;
      run(world, 8, {}, () => (maxY = Math.max(maxY, second.body.position.y)));
      expect(world.shots.bumper?.['0']).toBe(1);
      expect(world.game.score).toBeGreaterThanOrEqual(100);
      // Kicked back up off the bumper instead of passing through it.
      expect(maxY).toBeLessThan(bumper.y);
      expect(second.body.velocity.y).toBeLessThan(0);
    });

    it('every per-ball loop runs 600 frames with two balls without throwing', () => {
      const { world } = twoBalls();
      world.forceDoorOpen();
      for (const ball of world.balls) ball.flipped = true;
      expect(() =>
        run(world, 600, {}, () => {
          // Keep both balls on the table and the game going.
          if (world.balls.length < 2) world.addBall({ x: TABLE.centerX, y: 300 });
          world.game.ballsLeft = 3;
          if (world.transition) world.transition = null;
        }),
      ).not.toThrow();
      expect(world.balls.length).toBeGreaterThanOrEqual(1);
    });

    it('the gate closes and the door opens per ball', () => {
      const { world, second } = twoBalls();
      run(world, 2);
      expect(second.body.collisionFilter.mask! & CATEGORY.GATE).toBe(CATEGORY.GATE);
      world.forceDoorOpen();
      expect(world.balls.every((b) => (b.body.collisionFilter.mask! & CATEGORY.DOOR) === 0)).toBe(true);
      // A ball added while the door is open can use it too.
      expect(world.addBall({ x: 200, y: 400 }).body.collisionFilter.mask! & CATEGORY.DOOR).toBe(0);
    });

    it('with two balls a drain removes one and costs no ball', () => {
      const { world, second } = twoBalls();
      const events: GameEvent[] = [];
      Body.setPosition(second.body, { x: TABLE.centerX, y: 860 });
      run(world, 30, {}, () => events.push(...world.takeEvents()));
      expect(world.balls).toHaveLength(1);
      expect(world.balls[0]!.body).not.toBe(second.body);
      expect(world.game).toMatchObject({ status: 'playing', ballsLeft: 3 });
      expect(world.ballSaves).toBe(0);
      expect(events).not.toContain('drain');
    });

    it('through the door every other ball is removed', () => {
      const { world, second } = twoBalls();
      world.forceDoorOpen();
      second.flipped = true;
      Body.setPosition(second.body, { x: DOOR.x, y: 70 });
      Body.setVelocity(second.body, { x: 0, y: -14 });
      run(world, 20);
      expect(world.transition).toMatchObject({ toLevel: 1 });
      expect(world.balls).toEqual([second]);
      expect(second.state).toBe('parked');
    });

    it('the last ball is parked, never removed', () => {
      const world = new World();
      const only = world.balls[0]!;
      world.removeBall(only);
      expect(world.balls).toEqual([only]);
      expect(only.state).toBe('parked');
    });

    it('a captured ball is drawn and a parked one is not', () => {
      const { world, second } = twoBalls();
      second.state = 'captured';
      expect(ballsDrawnByCore(world)).toEqual(world.balls);
      second.layer = 'upper';
      expect(ballsDrawnByCore(world)).toEqual([world.balls[0]]);
      second.layer = 'lower';
      world.removeBall(world.balls[0]!);
      world.removeBall(second);
      expect(second.state).toBe('parked');
      expect(ballsDrawnByCore(world)).toEqual([]);
    });
  });

  describe('scoring extras (issue 1d)', () => {
    const recordEvents = (world: World) => {
      const events: GameEvent[] = [];
      return { events, each: () => events.push(...world.takeEvents()) };
    };
    /** Adds bumper and target hits by the first ball to the ball bonus tally (no points scored). */
    const tally = (world: World, bumpers: number, targets: number) => {
      const ball = world.balls[0]!;
      for (let i = 0; i < bumpers; i++) world.shot('bumper', '0', ball);
      for (let i = 0; i < targets; i++) world.shot('target', '0:0', ball);
    };

    it('a real plunger launch on Buttercup wins the skill shot on the lit lane', () => {
      const world = new World();
      expect(LEVELS[0]!.pony).toBe('Buttercup');
      const { events, each } = recordEvents(world);
      run(world, 30);
      // A full pull rides the dome down the orbit lane, lane 0, the first ball's lit lane (see the
      // sweep in skill-shot.test.ts; issue 2a moved the lanes).
      run(world, 45, { down: true });
      run(world, 60 * 6, {}, each);
      expect(world.shots.skillShot?.['']).toBe(1);
      expect(events).toContain('skillShot');
      expect(world.game.score).toBeGreaterThanOrEqual(POINTS.skillShot);
    });

    it('no skill shot after a flipper touch', () => {
      for (const flip of [false, true]) {
        const world = new World();
        world.game.status = 'playing';
        if (flip) {
          placeBall(world, 210, 760);
          run(world, 20);
          expect(world.ballFlipped).toBe(true);
        }
        // Drop the ball through lane 0 from above.
        const lane = world.table.rollovers[0]!;
        placeBall(world, lane.x, lane.y - 30, 0, 4);
        run(world, 20);
        expect(world.shots.rollover?.['0'], `flip ${flip}`).toBe(1);
        expect(world.shots.skillShot?.[''] ?? 0, `flip ${flip}`).toBe(flip ? 0 : 1);
      }
    });

    it('the ball bonus is paid on a drain, counted up while the next serve waits; a flipper press skips it', () => {
      const world = new World();
      world.game.status = 'playing';
      tally(world, 3, 2);
      const score = world.game.score;
      const { events, each } = recordEvents(world);
      placeBall(world, TABLE.centerX, 860);
      run(world, 30, {}, each);
      expect(world.game.ballsLeft).toBe(2);
      expect(world.game.score).toBe(score + 3 * BALL_BONUS.bumper + 2 * BALL_BONUS.target);
      expect(world.serveHeld).toBe(true);
      run(world, Math.ceil(BALL_BONUS.countMs / (1000 / 60)), {}, each);
      expect(events.filter((e) => e === 'bonusTick')).toHaveLength(BALL_BONUS.ticks - 1);
      expect(events).toContain('bonusDone');
      expect(world.serveHeld).toBe(true);
      world.skipHold();
      expect(world.serveHeld).toBe(false);
      expect(world.ballOnPlunger).toBe(true);

      // Untouched, the hold ends by itself; an empty tally holds nothing.
      tally(world, 1, 0);
      world.game.status = 'playing';
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.serveHeld).toBe(true);
      run(world, Math.ceil(BALL_BONUS.holdMs / (1000 / 60)));
      expect(world.serveHeld).toBe(false);
      expect(world.ballOnPlunger).toBe(true);
      world.game.ballsLeft = 3;
      world.game.status = 'playing';
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.ballsLeft).toBe(2);
      expect(world.serveHeld).toBe(false);
      expect(world.ballOnPlunger).toBe(true);
    });

    it('no ball bonus on a ball save: the tally stays for the rest of the turn', () => {
      const world = new World();
      launchBall(world, 60);
      run(world, 60);
      expect(world.ballSaveActive).toBe(true);
      tally(world, 4, 0);
      const score = world.game.score;
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.ballSaves).toBe(1);
      expect(world.game.score).toBe(score);
      expect(world.serveHeld).toBe(false);
      // The turn goes on; its drain pays all four.
      world.game.status = 'playing';
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.score).toBe(score + 4 * BALL_BONUS.bumper);
    });

    it('through a door the bonus is paid at the multiplier of the level being left, with no hold', () => {
      const world = new World();
      world.jumpToLevel(1);
      world.game.status = 'playing';
      world.forceDoorOpen();
      tally(world, 2, 1);
      const score = world.game.score;
      world.ballFlipped = true;
      placeBall(world, DOOR.x, 70, 0, -14);
      run(world, 20);
      expect(world.transition).toMatchObject({ toLevel: 2 });
      const bonus = (2 * BALL_BONUS.bumper + BALL_BONUS.target) * LEVELS[1]!.multiplier;
      expect(world.game.score).toBe(score + bonus);
      expect(world.serveHeld).toBe(false);
      run(world, Math.ceil(TRANSITION_MS / (1000 / 60)) + 1);
      expect(world.game.level).toBe(2);
      // The new level starts with an empty tally: a drain there pays nothing.
      const before = world.game.score;
      world.game.status = 'playing';
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.score).toBe(before);
    });

    it('the bonus of the last ball is added before game over and counts for the high score', () => {
      const world = new World();
      world.game.status = 'playing';
      world.game.ballsLeft = 1;
      tally(world, 5, 0);
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.status).toBe('gameOver');
      expect(world.game.score).toBe(5 * BALL_BONUS.bumper);
      expect(world.game.highScore).toBe(5 * BALL_BONUS.bumper);
      expect(world.serveHeld).toBe(false);
    });

    it('the bonus can open the door', () => {
      const world = new World();
      world.game.status = 'playing';
      world.game.levelScore = targetFor(LEVELS[0]!, 'normal') - 10;
      tally(world, 1, 0);
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.doorOpen).toBe(true);
      expect(world.doorPassable).toBe(true);
    });

    it('the final star pays the ball bonus and the win bonus', () => {
      const world = new World();
      world.jumpToLevel(FINAL_LEVEL);
      world.game.status = 'playing';
      world.forceDoorOpen();
      tally(world, 1, 1);
      const score = world.game.score;
      world.ballFlipped = true;
      const { x, y } = DOOR.finalTarget;
      placeBall(world, x, y + 60, 0, -12);
      run(world, 15);
      expect(world.game.status).toBe('won');
      // Win bonus (issue 3c): the ball bonus, then 50,000 and 25,000 for each of the 2 spare balls.
      const ballBonus = (BALL_BONUS.bumper + BALL_BONUS.target) * LEVELS[FINAL_LEVEL]!.multiplier;
      expect(world.game.score).toBe(score + ballBonus + WIN_BONUS.base + 2 * WIN_BONUS.perSpareBall);
    });

    it('combos chain the combo kinds of every issue, made by a ball; bullets count for nothing', () => {
      const world = new World();
      world.game.status = 'playing';
      const ball = world.balls[0]!;
      const { events, each } = recordEvents(world);
      for (const kind of ['bank', 'ramp', 'spinnerStart', 'saucer', 'mover', 'mover']) {
        world.shot(kind, '0', ball);
        run(world, 30, {}, each);
      }
      // Steps 2, 3, 4, 5, 5 at level 1's ×1.
      expect(world.shots.combo).toEqual({ '2': 1, '3': 1, '4': 1, '5': 2 });
      expect(world.game.score).toBe(POINTS.combo * (2 + 3 + 4 + 5 + 5));
      expect(events.filter((e) => e.startsWith('combo'))).toEqual(['combo2', 'combo3', 'combo4', 'combo5', 'combo5']);
      // Not a combo kind, or too slow: no combo.
      world.shot('spinner', '0', ball);
      run(world, 60 * 5);
      world.shot('bank', '0', ball);
      expect(world.shots.combo!['2']).toBe(1);
      // A bullet's shots neither combo nor add to the bonus tally.
      const score = world.game.score;
      world.shot('bank', '0', null);
      world.shot('bumper', '0', null);
      expect(world.game.score).toBe(score);
      // The drain pays the five combos made by the ball (and nothing for the bullet's bumper).
      placeBall(world, TABLE.centerX, 860);
      run(world, 30);
      expect(world.game.score).toBe(score + 5 * BALL_BONUS.combo);
    });
  });
});

describe('missions (issue 3a)', () => {
  /** Shots that finish the current mission of `world` (by the first ball, or the sparkle for `null`). */
  const finish = (world: World, ball: Ball | null = world.balls[0]!) => {
    const play = missionPlay(world);
    const { kind, id, count } = currentMission(play.state, play.set)!.goal;
    for (let i = play.state.progress; i < count; i++) world.shot(kind, id ?? '0', ball);
  };
  /** A world on Buttercup with its ball in play in the middle of the table. */
  const inPlay = () => {
    const world = new World();
    world.game.status = 'playing';
    placeBall(world, 280, 420);
    return world;
  };
  /** Ends a running multiball the way 1c does in play: out of the grace period, down to one ball. */
  const endMultiball = (world: World) => {
    multiballState(world).startedAt = -Infinity;
    for (const ball of world.balls.slice(1)) world.removeBall(ball);
    placeBall(world, 280, 420);
    world.step(NO_CONTROLS);
  };

  it('finishing mission 1 fills the magic meter, at once or once the sparkle is gone', () => {
    const world = inPlay();
    finish(world);
    expect(world.charge.value).toBe(CHARGE_THRESHOLD);
    expect(missionPlay(world).state.index).toBe(1);

    const flying = inPlay();
    fire(flying, 0);
    expect(flying.bullets).toHaveLength(1);
    expect(flying.charge.value).toBe(0);
    finish(flying);
    flying.step(NO_CONTROLS);
    expect(flying.charge.value).toBeLessThan(CHARGE_THRESHOLD);
    run(flying, 60 * 13, {}, () => flying.bullets.length > 0 && placeBall(flying, 280, 420));
    expect(flying.bullets).toHaveLength(0);
    expect(flying.charge.value).toBe(CHARGE_THRESHOLD);
  });

  it('the magic sparkle advances a mission (not a combo or skill shot goal)', () => {
    const world = inPlay();
    world.shot('saucer', 'side-saucer', null);
    expect(missionPlay(world).state.progress).toBe(1);
    world.jumpToLevel(5);
    world.shot('combo', '3', null);
    expect(missionPlay(world).state.progress).toBe(0);
    world.shot('combo', '3', world.balls[0]!);
    expect(missionPlay(world).state.progress).toBe(1);
  });

  it('finishing mission 3 pays and starts the multiball; the set starts over when it has ended', () => {
    const world = inPlay();
    finish(world);
    finish(world);
    const score = world.game.score;
    finish(world);
    expect(world.game.score - score).toBeGreaterThanOrEqual(POINTS.missionSet);
    world.step(NO_CONTROLS);
    expect(world.multiballActive).toBe(true);
    expect(missionPlay(world).state.index).toBe(3);
    // The set waits while the multiball runs: nothing counts.
    world.shot('saucer', 'side-saucer', world.balls[0]!);
    expect(missionPlay(world).state).toMatchObject({ index: 3, progress: 0 });
    endMultiball(world);
    expect(world.multiballActive).toBe(false);
    expect(missionPlay(world).state).toEqual({ index: 0, progress: 0, completedSets: 1 });
    world.shot('saucer', 'side-saucer', world.balls[0]!);
    expect(missionPlay(world).state.progress).toBe(1);
  });

  it('mission 3 during a held serve pays at once and starts the multiball after the next launch', () => {
    const world = inPlay();
    startOnMission(world, 3);
    // A drain with a ball bonus to count up holds the next serve.
    world.shot('bumper', '0', world.balls[0]!);
    placeBall(world, TABLE.centerX, 860);
    run(world, 30);
    expect(world.serveHeld).toBe(true);
    const score = world.game.score;
    finish(world, null);
    expect(world.game.score - score).toBe(POINTS.missionSet);
    run(world, 10);
    expect(world.multiballActive).toBe(false);
    expect(missionPlay(world).multiballOwed).toBe(true);
    run(world, Math.ceil(BALL_BONUS.holdMs / (1000 / 60)));
    expect(world.ballOnPlunger).toBe(true);
    run(world, 30);
    // Not while the player's ball still waits on the plunger.
    expect(world.multiballActive).toBe(false);
    launchBall(world, 45);
    run(world, 30);
    expect(world.multiballActive).toBe(true);
    expect(missionPlay(world).multiballOwed).toBe(false);
  });

  it('mission 3 while a multiball runs pays at once and starts a new multiball when that one ends', () => {
    const world = inPlay();
    expect(startMultiball(world)).toBe(true);
    const first = multiballState(world).startedAt;
    startOnMission(world, 3);
    const score = world.game.score;
    finish(world, null);
    // Paid with the running multiball's ×2.
    expect(world.game.score - score).toBe(POINTS.missionSet * 2);
    run(world, 10);
    expect(multiballState(world).startedAt).toBe(first);
    expect(missionPlay(world).multiballOwed).toBe(true);
    endMultiball(world);
    expect(world.multiballActive).toBe(true);
    expect(multiballState(world).startedAt).toBeGreaterThan(first);
    expect(missionPlay(world).state.index).toBe(3);
    endMultiball(world);
    expect(missionPlay(world).state.index).toBe(0);
  });

  it('progress survives a drain', () => {
    const world = inPlay();
    finish(world);
    expect(missionPlay(world).state).toMatchObject({ index: 1, progress: 0 });
    startOnMission(world, 3);
    world.shot('ramp', 'left-ramp', world.balls[0]!);
    placeBall(world, TABLE.centerX, 860);
    run(world, 30);
    expect(world.game.ballsLeft).toBe(2);
    expect(missionPlay(world).state).toMatchObject({ index: 2, progress: 1 });
  });

  it('a new level resets the missions; a multiball owed at the door is played on the next table', () => {
    const world = inPlay();
    startOnMission(world, 3);
    world.forceDoorOpen();
    world.endBall(world.balls[0]!, 'door');
    expect(world.transition).not.toBeNull();
    // A spinner still turning can finish a mission during the transition: paid, multiball owed.
    finish(world, null);
    run(world, Math.ceil(TRANSITION_MS / (1000 / 60)) + 2);
    expect(world.game.level).toBe(1);
    expect(missionPlay(world).set).toBe(MISSION_SETS[1]);
    expect(missionPlay(world).state).toEqual({ index: 0, progress: 0, completedSets: 0 });
    expect(world.multiballActive).toBe(false);
    launchBall(world, 45);
    run(world, 30);
    expect(world.multiballActive).toBe(true);
  });

  it('a new game resets the missions and drops an owed multiball', () => {
    const world = inPlay();
    finish(world);
    startOnMission(world, 3);
    world.game.status = 'gameOver';
    finish(world, null);
    expect(missionPlay(world).multiballOwed).toBe(true);
    world.restart('hard', 1234);
    expect(world.game.difficulty).toBe('hard');
    expect(missionPlay(world).state).toEqual({ index: 0, progress: 0, completedSets: 0 });
    expect(missionPlay(world).multiballOwed).toBe(false);
    launchBall(world, 45);
    run(world, 30);
    expect(world.multiballActive).toBe(false);
  });
});
