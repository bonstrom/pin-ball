/**
 * Ramps and rails (issue 1a). The physics tests step the real world on Buttercup's table (level 1),
 * whose layout has the ramp `left-ramp`.
 */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { CHARGE_THRESHOLD, PHYSICS, POINTS, TABLE } from './config';
import { LAYOUTS } from './layouts';
import { entryRule, measure, nearest, offsetSides, smooth, unit } from './ramp-geometry';
import { RAIL, rampOf, rampsOf, serveAtRamp, UPPER_MASK } from './ramps';
import { CATEGORY, type Point, type RampSpec } from './table';
import { NO_CONTROLS, World, type Ball, type Controls, type GameEvent } from './world';

const { Body } = Matter;

const SPEC = LAYOUTS[0]!.ramps![0]!;
const DIR = unit(SPEC.entry.direction);
const MOUTH = { x: (SPEC.entry.a.x + SPEC.entry.b.x) / 2, y: (SPEC.entry.a.y + SPEC.entry.b.y) / 2 };

function playing(): World {
  const world = new World();
  world.game.status = 'playing';
  return world;
}

/** Puts `ball` `back` px before the mouth (on the shot line, `side` px across), heading in at `speed`. */
function aimAtMouth(ball: Ball, speed: number, back = 40, side = 0): void {
  const across = unit({ x: SPEC.entry.b.x - SPEC.entry.a.x, y: SPEC.entry.b.y - SPEC.entry.a.y });
  Body.setPosition(ball.body, { x: MOUTH.x - DIR.x * back + across.x * side, y: MOUTH.y - DIR.y * back + across.y * side });
  Body.setVelocity(ball.body, { x: DIR.x * speed, y: DIR.y * speed });
}

/** Steps up to `frames` frames, collecting events, until `until` is true. Returns the frames run. */
function run(world: World, frames: number, events: GameEvent[] = [], until?: () => boolean, controls: Partial<Controls> = {}): number {
  for (let i = 0; i < frames; i++) {
    world.step({ ...NO_CONTROLS, ...controls });
    events.push(...world.takeEvents());
    if (until?.()) return i + 1;
  }
  return frames;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

describe('ramp geometry and the entry rule', () => {
  const ramp: Pick<RampSpec, 'entry' | 'minSpeed'> = {
    entry: { a: { x: 100, y: 500 }, b: { x: 160, y: 500 }, direction: { x: 0, y: -1 } },
    minSpeed: 14,
  };

  it('goes up only through the mouth, the right way, at minSpeed or more', () => {
    expect(entryRule(ramp, { x: 130, y: 505 }, { x: 0, y: -14 })).toBe('up');
    expect(entryRule(ramp, { x: 105, y: 505 }, { x: 3, y: -20 })).toBe('up');
    expect(entryRule(ramp, { x: 130, y: 505 }, { x: 8, y: -13.9 })).toBe('slow');
    expect(entryRule(ramp, { x: 130, y: 495 }, { x: 0, y: 20 })).toBe('wrong');
    expect(entryRule(ramp, { x: 130, y: 495 }, { x: 20, y: 0 })).toBe('wrong');
    expect(entryRule(ramp, { x: 170, y: 505 }, { x: 0, y: -20 })).toBe('outside');
  });

  it('smooths through the control points and finds the nearest point along the path', () => {
    const controls = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    const points = smooth(controls, 10);
    expect(points[0]).toEqual(controls[0]);
    expect(points[points.length - 1]).toEqual(controls[2]);
    expect(points.length).toBeGreaterThan(15);
    for (const c of controls) expect(Math.min(...points.map((p) => dist(p, c)))).toBeLessThan(1e-9);
    const path = measure([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]);
    expect(path.length).toBe(200);
    const n = nearest(path, { x: 104, y: 50 });
    expect(n.seg).toBe(1);
    expect(n.s).toBeCloseTo(150);
    expect(n.dist).toBeCloseTo(4);
    expect(n.tangent).toEqual({ x: 0, y: 1 });
    // Limited to a window of segments.
    expect(nearest(path, { x: 104, y: 50 }, 0, 0).seg).toBe(0);
  });

  it('offsets both sides of a path by the half width', () => {
    const [left, right] = offsetSides([{ x: 0, y: 0 }, { x: 100, y: 0 }], () => 10);
    // Walking +x with y down, the left hand is at -y.
    expect(left).toEqual([{ x: 0, y: -10 }, { x: 100, y: -10 }]);
    expect(right).toEqual([{ x: 0, y: 10 }, { x: 100, y: 10 }]);
  });
});

describe("Buttercup's ramp", () => {
  it('a fast ball goes up, rides the rail, leaves at the exit and scores the ramp once', () => {
    const world = playing();
    const ball = world.balls[0]!;
    aimAtMouth(ball, SPEC.minSpeed + 2);
    const events: GameEvent[] = [];
    run(world, 30, events, () => ball.layer === 'upper');
    expect(ball.layer).toBe('upper');
    expect(ball.body.collisionFilter.mask).toBe(UPPER_MASK);
    expect(events).toContain('rampEnter');
    expect(rampOf(ball)?.spec.id).toBe('left-ramp');

    // Ride to the end, watching the ball stay between the rails.
    const path = measure(SPEC.path);
    let widest = 0;
    let lastS = 0;
    const frames = run(world, 6 * 60, events, () => {
      if (ball.layer === 'lower') return true;
      const n = nearest(path, ball.body.position);
      if (n.s > 30) widest = Math.max(widest, n.dist);
      lastS = Math.max(lastS, n.s);
      return false;
    });
    expect(ball.layer).toBe('lower');
    expect(frames).toBeLessThan(3 * 60);
    expect(lastS).toBeGreaterThan(path.length - 40);
    expect(widest).toBeLessThan(RAIL.halfWidth - RAIL.wallWidth / 2 - PHYSICS.ballRadius);
    // Down at the exit, with the exit velocity, back on the lower layer.
    expect(dist(ball.body.position, SPEC.exit.at)).toBeLessThan(15);
    expect(ball.body.collisionFilter.mask! & CATEGORY.TABLE).toBeTruthy();
    expect(ball.body.collisionFilter.mask! & CATEGORY.RAIL).toBe(0);
    expect(world.shots.ramp).toEqual({ 'left-ramp': 1 });
    expect(world.game.score).toBe(POINTS.ramp);
    expect(events.filter((e) => e === 'ramp')).toHaveLength(1);
    expect(world.flashes.has('ramp:left-ramp')).toBe(true);

    // The exit feeds the right inlane: the ball rolls down onto the right flipper.
    const reached = run(world, 90, events, () => ball.body.position.y > 760 && ball.body.position.x > TABLE.centerX);
    expect(reached).toBeLessThan(90);
    expect(world.shots.ramp).toEqual({ 'left-ramp': 1 });
  });

  it('a slow ball rolls back out of the mouth and scores nothing', () => {
    for (const speed of [SPEC.minSpeed - 2, SPEC.minSpeed - 5]) {
      const world = playing();
      const ball = world.balls[0]!;
      aimAtMouth(ball, speed, 16);
      const events: GameEvent[] = [];
      let deepest = Infinity;
      run(world, 40, events, () => {
        deepest = Math.min(deepest, ball.body.position.y);
        // Stop once it is back out below the mouth (further down it meets the slingshot).
        return deepest < MOUTH.y - 10 && ball.body.position.y > MOUTH.y + 20;
      });
      // It got into the mouth, then came back out below it, heading down.
      expect(deepest, `speed ${speed}`).toBeLessThan(MOUTH.y - 10);
      expect(ball.body.position.y, `speed ${speed}`).toBeGreaterThan(MOUTH.y + 20);
      expect(ball.body.velocity.y).toBeGreaterThan(0);
      expect(ball.layer).toBe('lower');
      expect(events).not.toContain('rampEnter');
      expect(world.shots.ramp).toBeUndefined();
      expect(world.game.score).toBe(0);
    }
  });

  it('the speed threshold is minSpeed along the shot line', () => {
    const up = (speed: number) => {
      const world = playing();
      aimAtMouth(world.balls[0]!, speed, 12);
      run(world, 5);
      return world.balls[0]!.layer === 'upper';
    };
    // Gravity takes a little speed on the way in, so allow a small margin.
    expect(up(SPEC.minSpeed + 1)).toBe(true);
    expect(up(SPEC.minSpeed - 1)).toBe(false);
  });

  it('a ball on the rail passes over the playfield without hitting or scoring anything', () => {
    const world = playing();
    const ball = world.balls[0]!;
    // Since issue 2a the rail goes around the bumpers (they stay visible) but still crosses the
    // right deflector, the bank's lane and open table: anything solid down on the playfield.
    const below = world.engine.world.bodies.filter(
      (b) => b.collisionFilter.category !== CATEGORY.RAIL && b.collisionFilter.category !== CATEGORY.SENSOR_UPPER && !b.isSensor && b !== ball.body,
    );
    aimAtMouth(ball, 20);
    let over = 0;
    run(world, 4 * 60, [], () => {
      if (ball.layer === 'upper' && Matter.Query.point(below, ball.body.position).length > 0) over++;
      return world.shots.ramp !== undefined;
    });
    expect(over).toBeGreaterThan(0);
    expect(world.shots.bumper).toBeUndefined();
    expect(world.game.score).toBe(POINTS.ramp);
  });

  it('the magic sparkle fired at the mouth bounces off it and never goes up', () => {
    const world = playing();
    world.charge.value = CHARGE_THRESHOLD;
    world.step({ ...NO_CONTROLS, space: true, spacePressed: true });
    world.step(NO_CONTROLS);
    expect(world.bullets).toHaveLength(1);
    const bullet = world.bullets[0]!.body;
    Body.setPosition(bullet, { x: MOUTH.x - DIR.x * 30, y: MOUTH.y - DIR.y * 30 });
    Body.setVelocity(bullet, { x: DIR.x * 24, y: DIR.y * 24 });
    // Keep the ball out of the way, resting on the plunger.
    const events: GameEvent[] = [];
    let highest = Infinity;
    run(world, 20, events, () => {
      highest = Math.min(highest, bullet.position.y);
      // Stop once it is back out below the mouth (further down it meets the slingshot).
      return highest < MOUTH.y - 10 && bullet.position.y > MOUTH.y;
    });
    const [, apex] = rampsOf(world)[0]!.mouth;
    expect(highest).toBeGreaterThan(apex.y);
    expect(bullet.velocity.y).toBeGreaterThan(0);
    expect(events).not.toContain('rampEnter');
    expect(world.shots.ramp).toBeUndefined();
  });

  it('a ball coming out through the mouth the wrong way stays on the table', () => {
    const world = playing();
    const ball = world.balls[0]!;
    // Inside the V behind the mouth, heading out fast.
    Body.setPosition(ball.body, { x: MOUTH.x + DIR.x * 20, y: MOUTH.y + DIR.y * 20 });
    Body.setVelocity(ball.body, { x: -DIR.x * 20, y: -DIR.y * 20 });
    const events: GameEvent[] = [];
    run(world, 20, events);
    expect(ball.layer).toBe('lower');
    expect(events).not.toContain('rampEnter');
    expect(ball.body.position.y).toBeGreaterThan(MOUTH.y);
  });

  it('a ball that stalls on the rail for 2 s is moved to the exit', () => {
    const world = playing();
    const ball = world.balls[0]!;
    aimAtMouth(ball, 20);
    run(world, 30, [], () => ball.layer === 'upper');
    run(world, 20);
    const held = { ...ball.body.position };
    let frames = 0;
    // Hold it in place every frame, as if something stopped it.
    frames = run(world, 4 * 60, [], () => {
      if (ball.layer === 'lower') return true;
      Body.setPosition(ball.body, held);
      return false;
    });
    expect(ball.layer).toBe('lower');
    expect(frames).toBeGreaterThan(115);
    expect(frames).toBeLessThan(130);
    expect(dist(ball.body.position, SPEC.exit.at)).toBeLessThan(15);
    expect(world.shots.ramp).toEqual({ 'left-ramp': 1 });
  });

  it('the open door does not pull a ball on the rail, and it can use the door after coming down', () => {
    const world = playing();
    world.forceDoorOpen();
    const ball = world.balls[0]!;
    ball.flipped = true;
    aimAtMouth(ball, 20);
    run(world, 4 * 60, [], () => world.shots.ramp !== undefined || world.transition !== null);
    expect(world.transition).toBeNull();
    expect(world.shots.ramp).toEqual({ 'left-ramp': 1 });
    expect(ball.body.collisionFilter.mask! & CATEGORY.DOOR).toBe(0);
  });

  it('a door that opens while the ball is on the rail lets it through after it comes down', () => {
    const world = playing();
    const ball = world.balls[0]!;
    aimAtMouth(ball, 20);
    run(world, 10);
    expect(ball.layer).toBe('upper');
    world.forceDoorOpen();
    run(world, 4 * 60, [], () => ball.layer === 'lower');
    expect(ball.body.collisionFilter.mask! & CATEGORY.DOOR).toBe(0);
    // A door already open, or still shut, is left as it was.
    const shut = playing();
    aimAtMouth(shut.balls[0]!, 20);
    run(shut, 4 * 60, [], () => shut.shots.ramp !== undefined);
    expect(shut.balls[0]!.body.collisionFilter.mask! & CATEGORY.DOOR).toBeTruthy();
  });

  it('two balls can ride the same rail and each scores', () => {
    const world = playing();
    const first = world.balls[0]!;
    const second = world.addBall({ x: 0, y: 0 });
    aimAtMouth(first, 18);
    const events: GameEvent[] = [];
    run(world, 12, events);
    aimAtMouth(second, 18, 40, 10);
    run(world, 12, events);
    expect(first.layer).toBe('upper');
    expect(second.layer).toBe('upper');
    run(world, 4 * 60, events, () => (world.shots.ramp?.['left-ramp'] ?? 0) >= 2);
    expect(world.shots.ramp).toEqual({ 'left-ramp': 2 });
    expect(first.layer).toBe('lower');
    expect(second.layer).toBe('lower');
    expect(events.filter((e) => e === 'rampEnter')).toHaveLength(2);
    // Two ramps in a row are also a 2-combo (issue 1d).
    expect(world.game.score).toBe(2 * POINTS.ramp + 2 * POINTS.combo);
  });

  it('a ball on the rail keeps riding while another ball drains', () => {
    const world = playing();
    const rider = world.balls[0]!;
    aimAtMouth(rider, 20);
    run(world, 10);
    expect(rider.layer).toBe('upper');
    const other = world.addBall({ x: TABLE.centerX, y: 880 });
    run(world, 30, [], () => !world.balls.includes(other));
    expect(world.balls).toEqual([rider]);
    expect(world.game.ballsLeft).toBe(3);
    expect(rider.layer).toBe('upper');
    run(world, 4 * 60, [], () => world.shots.ramp !== undefined);
    expect(world.shots.ramp).toEqual({ 'left-ramp': 1 });
    expect(rider.state).toBe('live');
  });

  it('a level change while a ball is on the rail starts the new table clean', () => {
    const world = playing();
    aimAtMouth(world.balls[0]!, 20);
    run(world, 10);
    expect(world.balls[0]!.layer).toBe('upper');
    world.jumpToLevel(1);
    expect(world.balls[0]!.layer).toBe('lower');
    // The new table's own ramps (issue 2a gave every table one), none left from Buttercup's.
    expect(rampsOf(world).map((r) => r.spec)).toEqual(LAYOUTS[1]!.ramps ?? []);
    run(world, 30);
    expect(world.balls[0]!.layer).toBe('lower');
  });

  it('two rails that cross (Crystal, issue 2a): a ball on each rides through the crossing', () => {
    const CRYSTAL = 3;
    const world = playing();
    world.jumpToLevel(CRYSTAL);
    world.game.status = 'playing';
    const specs = LAYOUTS[CRYSTAL]!.ramps!;
    expect(specs).toHaveLength(2);
    const balls = specs.map((spec, i) => {
      const d = unit(spec.entry.direction);
      const at = { x: (spec.entry.a.x + spec.entry.b.x) / 2 - d.x * 30, y: (spec.entry.a.y + spec.entry.b.y) / 2 - d.y * 30 };
      const ball = i === 0 ? world.balls[0]! : world.addBall(at);
      Body.setPosition(ball.body, at);
      Body.setVelocity(ball.body, { x: d.x * 20, y: d.y * 20 });
      return ball;
    });
    run(world, 10);
    for (const ball of balls) expect(ball.layer).toBe('upper');
    let slowest = Infinity;
    // Well under the 2 s stall that would move a stuck ball to the exit.
    const frames = run(world, 90, [], () => {
      for (const ball of balls) if (ball.layer === 'upper') slowest = Math.min(slowest, Math.hypot(ball.body.velocity.x, ball.body.velocity.y));
      return specs.every((spec) => world.shots.ramp?.[spec.id] === 1);
    });
    expect(frames).toBeLessThan(90);
    expect(slowest).toBeGreaterThan(RAIL.minSpeed - 1);
  });

  it('?ramp=1 serves the ball into the mouth fast enough to go up', () => {
    const world = new World();
    serveAtRamp(world);
    expect(world.game.status).toBe('playing');
    run(world, 30, [], () => world.balls[0]!.layer === 'upper');
    expect(world.balls[0]!.layer).toBe('upper');
  });
});
