/** Headless physics checks of the whole simulation. */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { BULLET, CHARGE_THRESHOLD, TABLE } from './config';
import { togglePause } from './game-state';
import { NO_CONTROLS, World, type Controls } from './world';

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
    for (const t of world.table.targets) {
      placeBall(world, t.x + 6, t.y - 17, -2, 5);
      run(world, 3);
    }
    expect(world.bank.down).toEqual([true, true, true, true]);
    expect(world.game.score).toBe(4 * 250 + 1000);
    placeBall(world, TABLE.centerX, 600);
    run(world, 45);
    expect(world.bank.down).toEqual([false, false, false, false]);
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
    }
  });

  it('the slingshots do not ping-pong the ball between each other', () => {
    const world = new World();
    world.game.status = 'playing';
    placeBall(world, 150, 660, -4, 0);
    let kicks = 0;
    run(world, 60 * 10, {}, () => (kicks += world.takeEvents().filter((e) => e === 'slingshot').length));
    expect(kicks).toBeLessThan(10);
  });
});
