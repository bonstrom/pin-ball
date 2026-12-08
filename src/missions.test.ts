/** Issue 3a: the mission rules (pure), and the awards and resets as the feature applies them. */
import { describe, expect, it } from 'vitest';
import { POINTS } from './config';
import { applyDevSettings } from './dev';
import { LEVELS } from './levels';
import { MISSION_SETS } from './mission-sets';
import { missionPlay } from './missions-feature';
import {
  createMissionState,
  currentMission,
  matches,
  MISSIONS_PER_SET,
  onEvent,
  resetMissions,
  restartSet,
  setDone,
  startAt,
  type Mission,
  BALL_ONLY_KINDS,
} from './missions';
import { World } from './world';

const SET: Mission[] = [
  { title: 'One', goal: { kind: 'bumper', count: 2 }, award: 'points' },
  { title: 'Two', goal: { kind: 'ramp', id: 'left', count: 1 }, award: 'points' },
  { title: 'Three', goal: { kind: 'combo', id: '3', count: 1 }, award: 'multiball' },
];

describe('mission rules', () => {
  it('plays the missions in order and reports progress, a mission done and the set done', () => {
    const s = createMissionState();
    expect(currentMission(s, SET)?.title).toBe('One');
    expect(onEvent(s, SET, 'bumper', '0')).toBe('progress');
    expect(s.progress).toBe(1);
    expect(onEvent(s, SET, 'bumper', '2')).toBe('missionDone');
    expect(s).toEqual({ index: 1, progress: 0, completedSets: 0 });
    expect(onEvent(s, SET, 'ramp', 'left')).toBe('missionDone');
    expect(onEvent(s, SET, 'combo', '3')).toBe('allDone');
    expect(s).toEqual({ index: MISSIONS_PER_SET, progress: 0, completedSets: 1 });
    expect(setDone(s)).toBe(true);
    expect(currentMission(s, SET)).toBeNull();
    // A finished set takes nothing more until it restarts.
    expect(onEvent(s, SET, 'bumper', '0')).toBe('none');
  });

  it('only the current mission advances', () => {
    const s = createMissionState();
    // Mission 2's and 3's shots do nothing while mission 1 runs.
    expect(onEvent(s, SET, 'ramp', 'left')).toBe('none');
    expect(onEvent(s, SET, 'combo', '3')).toBe('none');
    expect(s.progress).toBe(0);
    onEvent(s, SET, 'bumper', '0');
    onEvent(s, SET, 'bumper', '0');
    // Mission 1's bumpers no longer count once mission 2 runs.
    expect(onEvent(s, SET, 'bumper', '0')).toBe('none');
    expect(s).toEqual({ index: 1, progress: 0, completedSets: 0 });
  });

  it('a named element only counts itself; an unnamed goal takes any of its kind', () => {
    const named = SET[1]!.goal;
    expect(matches(named, 'ramp', 'left')).toBe(true);
    expect(matches(named, 'ramp', 'right')).toBe(false);
    expect(matches(named, 'saucer', 'left')).toBe(false);
    expect(matches(SET[0]!.goal, 'bumper', '3')).toBe(true);
    // A combo goal names its step: a 2-combo is not a 3-combo.
    expect(matches(SET[2]!.goal, 'combo', '2')).toBe(false);
  });

  it('the magic sparkle counts, except for combos and skill shots', () => {
    expect(matches({ kind: 'bumper', count: 1 }, 'bumper', '0', false)).toBe(true);
    expect(matches({ kind: 'spinner', id: 'lane', count: 1 }, 'spinner', 'lane', false)).toBe(true);
    expect(matches({ kind: 'combo', id: '3', count: 1 }, 'combo', '3', false)).toBe(false);
    expect(matches({ kind: 'skillShot', count: 1 }, 'skillShot', '', false)).toBe(false);
  });

  it('restarts a finished set at mission 1 (only a finished one); a reset clears everything', () => {
    const s = createMissionState();
    onEvent(s, SET, 'bumper', '0');
    restartSet(s);
    expect(s.progress).toBe(1);
    startAt(s, 2);
    onEvent(s, SET, 'combo', '3');
    restartSet(s);
    expect(s).toEqual({ index: 0, progress: 0, completedSets: 1 });
    onEvent(s, SET, 'bumper', '0');
    resetMissions(s);
    expect(s).toEqual({ index: 0, progress: 0, completedSets: 0 });
  });

  it('`finishNow` (the dev setting) completes the current mission on a matching shot', () => {
    const s = createMissionState();
    expect(onEvent(s, SET, 'bumper', '0', true, true)).toBe('missionDone');
    startAt(s, 7);
    expect(s.index).toBe(MISSIONS_PER_SET - 1);
  });
});

describe('mission awards (issue 3a)', () => {
  /**
   * Finishes the current mission of `world`. The shots come from the magic sparkle (ball null),
   * so they start no combo and the score changes by the awards alone; ball-only kinds use the ball.
   */
  function finish(world: World): void {
    const play = missionPlay(world);
    const { kind, id, count } = currentMission(play.state, play.set)!.goal;
    const ball = BALL_ONLY_KINDS.includes(kind) ? world.balls[0]! : null;
    for (let i = play.state.progress; i < count; i++) world.shot(kind, id ?? '0', ball);
  }

  it('missions 1 and 2 pay POINTS.mission × level and fill the meter; mission 3 pays POINTS.missionSet × level', () => {
    const world = new World();
    world.jumpToLevel(1);
    world.game.status = 'playing';
    const level = LEVELS[1]!.multiplier;
    for (const n of [1, 2]) {
      world.charge.value = 0;
      const score = world.game.score;
      finish(world);
      expect(world.game.score - score, `mission ${n}`).toBe(POINTS.mission * level);
      expect(world.charge.value, `mission ${n}`).toBe(world.charge.threshold);
      expect(world.takeEvents()).toContain('missionDone');
      expect(missionPlay(world).banner).toMatchObject({ kind: 'mission', points: POINTS.mission * level, title: MISSION_SETS[1]![n - 1]!.title });
    }
    world.charge.value = 0;
    const score = world.game.score;
    finish(world);
    expect(world.game.score - score).toBe(POINTS.missionSet * level);
    // Mission 3 pays points and a multiball, not the meter.
    expect(world.charge.value).toBe(0);
    expect(world.takeEvents()).toContain('missionSetDone');
    expect(missionPlay(world).banner).toMatchObject({ kind: 'set', points: POINTS.missionSet * level });
    expect(missionPlay(world).multiballOwed).toBe(true);
  });

  it('progress steps emit missionProgress, except a spinner goal (the spinner has its own sound)', () => {
    const world = new World();
    world.shot('saucer', 'side-saucer', null);
    expect(world.takeEvents()).toEqual(['missionProgress']);
    world.jumpToLevel(1);
    missionPlay(world).state.index = 1; // Cider's spinner mission
    world.shot('spinner', 'lane', null);
    expect(world.takeEvents()).toEqual([]);
    expect(missionPlay(world).state.progress).toBe(1);
  });

  it('dev settings: ?mission=N starts on mission N of the level, ?missiondone=1 finishes it on the next shot', () => {
    const world = new World();
    applyDevSettings(world, '?level=6&mission=3&missiondone=1');
    expect(world.game.level).toBe(5);
    expect(missionPlay(world).state.index).toBe(2);
    world.shot('bumper', '0', null);
    expect(missionPlay(world).state.index).toBe(2);
    world.shot('ramp', 'right-ramp', world.balls[0]!);
    expect(missionPlay(world).state.index).toBe(MISSIONS_PER_SET);
    // Once only.
    applyDevSettings(world, '?mission=1');
    world.shot('combo', '3', world.balls[0]!);
    expect(missionPlay(world).state).toMatchObject({ index: 0, progress: 1 });
    applyDevSettings(world, '?mission=9');
    expect(missionPlay(world).state.index).toBe(0);
  });

  it('every table has its own set; a new table starts at mission 1', () => {
    const world = new World();
    finish(world);
    for (let level = 0; level < LEVELS.length; level++) {
      world.jumpToLevel(level);
      expect(missionPlay(world).set).toBe(MISSION_SETS[level]);
      expect(missionPlay(world).state).toEqual({ index: 0, progress: 0, completedSets: 0 });
    }
  });
});
