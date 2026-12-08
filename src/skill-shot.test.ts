import { describe, expect, it } from 'vitest';
import { PHYSICS, PLUNGER, SKILL_SHOT, TABLE } from './config';
import type { Feature } from './features';
import { FEATURES } from './features/index';
import { LEVELS } from './levels';
import { closeSkillShot, hitLane, isOpen, litLane, offerSkillShot, updateSkillShot } from './skill-shot';
import { NO_CONTROLS, World } from './world';

describe('skill shot rules', () => {
  it('rotates the lit lane ball by ball; one rollover is always lit; none gives no chance', () => {
    expect([0, 1, 2, 3, 4].map((serve) => litLane(serve, 3))).toEqual([0, 1, 2, 0, 1]);
    expect([0, 1, 2].map((serve) => litLane(serve, 1))).toEqual([0, 0, 0]);
    expect(litLane(0, 0)).toBeNull();
    expect(isOpen(offerSkillShot(0, 0, false))).toBe(false);
  });

  it('is not offered on a ball-saver re-serve', () => {
    expect(isOpen(offerSkillShot(1, 3, true))).toBe(false);
    expect(offerSkillShot(1, 3, false).lane).toBe(1);
  });

  it('the lit lane wins once; another lane leaves the chance open', () => {
    const shot = offerSkillShot(1, 3, false);
    updateSkillShot(shot, 1000, false, false);
    expect(hitLane(shot, 0, 1500, false)).toBe(false);
    expect(isOpen(shot)).toBe(true);
    expect(hitLane(shot, 1, 1600, false)).toBe(true);
    expect(isOpen(shot)).toBe(false);
    expect(hitLane(shot, 1, 1700, false)).toBe(false);
  });

  it('the window is counted from the launch, and a ball back on the plunger starts it again', () => {
    const shot = offerSkillShot(0, 3, false);
    // Waiting on the plunger does not use up the window.
    updateSkillShot(shot, 50_000, true, false);
    expect(shot.launchedAt).toBeNull();
    updateSkillShot(shot, 60_000, false, false);
    expect(shot.launchedAt).toBe(60_000);
    updateSkillShot(shot, 61_000, true, false);
    expect(shot.launchedAt).toBeNull();
    updateSkillShot(shot, 62_000, false, false);
    updateSkillShot(shot, 62_000 + SKILL_SHOT.windowMs, false, false);
    expect(hitLane({ ...shot }, 0, 62_000 + SKILL_SHOT.windowMs, false)).toBe(true);
    updateSkillShot(shot, 62_001 + SKILL_SHOT.windowMs, false, false);
    expect(isOpen(shot)).toBe(false);
  });

  it('a hit just past the window, or after a flipper touch, does not count', () => {
    const late = offerSkillShot(0, 3, false);
    updateSkillShot(late, 0, false, false);
    expect(hitLane(late, 0, SKILL_SHOT.windowMs + 1, false)).toBe(false);
    expect(isOpen(late)).toBe(false);

    const flipped = offerSkillShot(0, 3, false);
    expect(hitLane(flipped, 0, 10, true)).toBe(false);
    updateSkillShot(flipped, 20, false, true);
    expect(isOpen(flipped)).toBe(false);
    const closed = offerSkillShot(0, 3, false);
    closeSkillShot(closed);
    expect(hitLane(closed, 0, 10, false)).toBe(false);
  });
});

/** Plunger pulls in frames: 1 frame is the weakest launch, `FULL` frames (or more) full power. */
const FULL = Math.ceil(PLUNGER.chargeMs / PHYSICS.stepMs);

/**
 * Launches the served ball on `level` with a pull of `pull` frames and returns the rollover lanes
 * it touches before it touches a flipper and within the skill-shot window (the lanes a skill
 * shot could be won on).
 */
function lanesReached(level: number, pull: number): Set<number> {
  const hits = new Set<number>();
  let launchedAt: number | null = null;
  const probe: Feature = {
    onStep: (world) => {
      const { x, y } = world.ball.position;
      if (launchedAt === null && !(x > TABLE.laneWallX && y > PLUNGER.restY - PHYSICS.ballRadius - 20)) launchedAt = world.time;
    },
    onShot: (world, kind, id, ball) => {
      if (kind !== 'rollover' || !ball || ball.flipped || launchedAt === null) return;
      if (world.time - launchedAt <= SKILL_SHOT.windowMs) hits.add(Number(id));
    },
  };
  // The real table, toys and ramp mouths included (issue 2a).
  const world = new World(0, [...FEATURES, probe]);
  world.jumpToLevel(level);
  for (let i = 0; i < 30; i++) world.step(NO_CONTROLS);
  for (let i = 0; i < pull; i++) world.step({ ...NO_CONTROLS, down: true });
  const ball = world.balls[0]!;
  for (let i = 0; i < (SKILL_SHOT.windowMs / PHYSICS.stepMs) + 60; i++) {
    world.step(NO_CONTROLS);
    if (ball.flipped || world.ballSaves > 0 || world.balls[0] !== ball) break;
    if (launchedAt !== null && world.time - launchedAt > SKILL_SHOT.windowMs) break;
  }
  return hits;
}

/** The longest run of consecutive pulls in `pulls` (sorted). */
function widest(pulls: number[]): number {
  let best = 0;
  let run = 0;
  pulls.forEach((p, i) => {
    run = i > 0 && pulls[i - 1] === p - 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/**
 * Issue 2a: a skill shot is a matter of skill. Every table has at least two lanes, and each lane
 * is reached by a band of at least this many consecutive frames of pull.
 */
const MIN_BAND = 6;

/** Groups the pulls that reach `lane` into bands like "12-20, 31". */
function bands(pulls: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < pulls.length; ) {
    let j = i;
    while (j + 1 < pulls.length && pulls[j + 1] === pulls[j]! + 1) j++;
    out.push(i === j ? `${pulls[i]}` : `${pulls[i]}-${pulls[j]}`);
    i = j + 1;
  }
  return out.join(', ') || 'none';
}

describe('skill shot reach (plunger power sweep)', () => {
  it('on every table each lane is reached by a wide band of plunger pulls and missed by others', () => {
    const report: string[] = [`pull frames 1..${FULL} (${FULL} = full power)`];
    const unreachable: string[] = [];
    const narrow: string[] = [];
    LEVELS.forEach((level, index) => {
      const reached: Set<number>[] = [];
      for (let pull = 1; pull <= FULL; pull++) reached.push(lanesReached(index, pull));
      const lanes = new World(0, []);
      lanes.jumpToLevel(index);
      const count = lanes.table.rollovers.length;
      expect(count, `${level.pony}: lanes`).toBeGreaterThanOrEqual(2);
      for (let lane = 0; lane < count; lane++) {
        const pulls = reached.flatMap((set, i) => (set.has(lane) ? [i + 1] : []));
        report.push(`${level.pony} lane ${lane}: ${bands(pulls)} (widest band ${widest(pulls)})`);
        // Every lane has to be missable, reachable, and won by a band of pulls, not one frame.
        expect(pulls.length, `${level.pony} lane ${lane} is hit by every power`).toBeLessThan(FULL);
        if (pulls.length === 0) unreachable.push(`${level.pony} lane ${lane}`);
        if (widest(pulls) < MIN_BAND) narrow.push(`${level.pony} lane ${lane}: ${bands(pulls)}`);
      }
    });
    report.push(`unreachable: ${unreachable.join('; ') || 'none'}`);
    console.log(report.join('\n'));
    expect(unreachable).toEqual([]);
    expect(narrow).toEqual([]);
  }, 120_000);
});
