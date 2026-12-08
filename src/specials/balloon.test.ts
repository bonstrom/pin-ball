/** Confetti's balloon (issue 3b), in the real world. */
import { describe, expect, it } from 'vitest';
import { capturesOf } from '../capture';
import { SPECIAL, TABLE } from '../config';
import { SPECIAL_ZONES, LAYOUTS } from '../layouts';
import { startMultiball } from '../multiball';
import { TRANSITION_MS } from '../world';
import { BALLOON, balloonFill, balloonOf, balloonNow } from './balloon';
import { Body, FRAME_MS, fireSparkle, inOutlane, place, run, tableWorld, worth } from './testing';

const frames = (ms: number) => Math.ceil(ms / FRAME_MS);

/** A Confetti world with the ball dropped onto the balloon from just above it. */
function ride() {
  const world = tableWorld(2);
  const { at } = balloonOf(world)!.spec;
  place(world.balls[0]!, { x: at.x, y: at.y - 40 }, { x: 0, y: 2 });
  return world;
}

describe('balloon (Confetti)', () => {
  it('only Confetti has it, tied inside the reserved column', () => {
    const spec = balloonOf(tableWorld(2))!.spec;
    const zone = SPECIAL_ZONES[2]!.rects[0]!;
    expect(spec.at.x - spec.r).toBeGreaterThanOrEqual(zone.x);
    expect(spec.at.x + spec.r).toBeLessThanOrEqual(zone.x + zone.w);
    expect(spec.at.y + spec.r).toBeLessThanOrEqual(zone.y + zone.h);
    expect(spec.topY).toBeGreaterThanOrEqual(zone.y);
    for (let level = 0; level < LAYOUTS.length; level++) if (level !== 2) expect(balloonOf(tableWorld(level))).toBeNull();
  });

  it('a ball touching it is caught (capture), scores 500 × multipliers and rides up the column in about 1.5 s', () => {
    const world = ride();
    const ball = world.balls[0]!;
    const before = world.game.score;
    const events = run(world, 15, {}, () => ball.state === 'captured');
    expect(ball.state).toBe('captured');
    expect(events).toContain('balloon');
    expect(world.shots.balloon).toEqual({ '': 1 });
    expect(world.game.score - before).toBe(worth(world, SPECIAL.balloon));
    expect(capturesOf(world)).toHaveLength(1);
    const zone = SPECIAL_ZONES[2]!.rects[0]!;
    let lastY = ball.body.position.y;
    let ridden = 0;
    run(world, 200, {}, () => {
      if (ball.state !== 'captured') return true;
      ridden++;
      const { x, y } = ball.body.position;
      expect(x).toBeGreaterThanOrEqual(zone.x);
      expect(x).toBeLessThanOrEqual(zone.x + zone.w);
      expect(y).toBeLessThanOrEqual(lastY + 0.5);
      lastY = y;
    });
    expect(ridden * FRAME_MS).toBeGreaterThan(BALLOON.liftMs - 100);
    expect(ridden * FRAME_MS).toBeLessThan(BALLOON.liftMs + 50);
    // Let go at the top with the small drift to the right.
    const spec = balloonOf(world)!.spec;
    expect(ball.state).toBe('live');
    expect(Math.abs(ball.body.position.y - spec.topY)).toBeLessThan(8);
    expect(balloonOf(world)!.phase).toBe('refilling');
  });

  it('lets the ball go somewhere safe: into the open table, never an outlane', () => {
    const world = ride();
    const ball = world.balls[0]!;
    run(world, 200, {}, () => ball.state === 'live' && balloonOf(world)!.phase === 'refilling');
    let lowest = 0;
    run(world, 6 * 60, {}, () => {
      if (world.game.ballsLeft < 3) return true;
      const { x, y } = ball.body.position;
      expect(inOutlane(x, y), `${x.toFixed(0)}, ${y.toFixed(0)}`).toBe(false);
      expect(x).toBeLessThan(TABLE.laneWallX);
      lowest = Math.max(lowest, y);
    });
    // It came down into the flipper area (or drained between the flippers), not into a lane.
    expect(lowest).toBeGreaterThan(640);
  });

  it('refills for 6 s: until then a ball passes the spot; then it catches again', () => {
    const world = ride();
    const ball = world.balls[0]!;
    run(world, 200, {}, () => ball.state === 'live' && balloonOf(world)!.phase === 'refilling');
    const { at } = balloonOf(world)!.spec;
    place(ball, { x: at.x, y: at.y - 40 }, { x: 0, y: 2 });
    run(world, 20);
    expect(ball.state).toBe('live');
    expect(world.shots.balloon).toEqual({ '': 1 });
    expect(balloonFill(world, balloonOf(world)!)).toBeLessThan(1);
    run(world, frames(BALLOON.refillMs));
    expect(balloonOf(world)!.phase).toBe('ready');
    // (The first ball may have drained meanwhile and been served again.)
    const next = world.balls[0]!;
    place(next, { x: at.x, y: at.y - 40 }, { x: 0, y: 2 });
    run(world, 20, {}, () => next.state === 'captured');
    expect(world.shots.balloon).toEqual({ '': 2 });
  });

  it('with the only ball in the balloon the game never hangs, and the ball saver waits for it', () => {
    const world = ride();
    const ball = world.balls[0]!;
    world.ballSaveUntil = world.time + 3000;
    run(world, 15, {}, () => ball.state === 'captured');
    expect(world.ballSaveUntil - world.time).toBeGreaterThan(3000 + BALLOON.liftMs - 400);
    run(world, frames(BALLOON.liftMs) + 2);
    expect(ball.state).toBe('live');
    expect(world.balls).toEqual([ball]);
    // And it plays on to a drain as normal.
    const before = world.game.ballsLeft;
    world.ballSaveUntil = 0;
    run(world, 60 * 20, {}, () => world.game.ballsLeft < before);
    expect(world.game.ballsLeft).toBe(before - 1);
  });

  it('with three balls: a second ball at the spot passes while one rides; a drain beside the held ball costs nothing', () => {
    const world = tableWorld(2);
    run(world, 30);
    run(world, 60, { down: true });
    run(world, 1);
    expect(startMultiball(world)).toBe(true);
    run(world, 150);
    const [first, second, third] = world.balls;
    const { at } = balloonOf(world)!.spec;
    place(first!, { x: at.x, y: at.y - 30 }, { x: 0, y: 2 });
    run(world, 10, {}, () => first!.state === 'captured');
    expect(first!.state).toBe('captured');
    place(second!, { x: at.x, y: at.y - 40 }, { x: 0, y: 3 });
    run(world, 20);
    expect(second!.state).toBe('live');
    expect(world.shots.balloon).toEqual({ '': 1 });
    const left = world.game.ballsLeft;
    place(third!, { x: TABLE.centerX, y: 880 });
    run(world, 30, {}, () => !world.balls.includes(third!));
    expect(world.balls).not.toContain(third);
    expect(world.game.ballsLeft).toBe(left);
    run(world, frames(BALLOON.liftMs));
    expect(first!.state).toBe('live');
  });

  it('a ball leaving through the door while another rides drops the hold; the next table starts clean', () => {
    const world = tableWorld(2);
    world.forceDoorOpen();
    const rider = world.balls[0]!;
    const other = world.addBall({ x: 300, y: 300 });
    const { at } = balloonOf(world)!.spec;
    place(rider, { x: at.x, y: at.y - 30 }, { x: 0, y: 2 });
    run(world, 10, {}, () => rider.state === 'captured');
    world.endBall(other, 'door');
    run(world, frames(TRANSITION_MS) + 2);
    expect(world.game.level).toBe(3);
    expect(balloonOf(world)).toBeNull();
    expect(capturesOf(world)).toHaveLength(0);
    expect(world.balls).toHaveLength(1);
    expect(world.balls[0]!.state).toBe('live');
  });

  it('the sparkle and a ball on a rail pass it', () => {
    const world = tableWorld(2);
    const { at } = balloonOf(world)!.spec;
    fireSparkle(world);
    const b = world.bullets[0]!.body;
    Body.setPosition(b, at);
    Body.setVelocity(b, { x: 0, y: 0 });
    run(world, 1);
    const ball = world.balls[0]!;
    ball.layer = 'upper';
    place(ball, at);
    run(world, 1);
    expect(world.shots.balloon).toBeUndefined();
    expect(ball.state).toBe('live');
  });

  it('?special=now serves the ball into the balloon', () => {
    const world = tableWorld(2);
    world.game.status = 'ready';
    balloonNow(world);
    expect(world.balls[0]!.state).toBe('captured');
    expect(world.game.status).toBe('playing');
  });
});
