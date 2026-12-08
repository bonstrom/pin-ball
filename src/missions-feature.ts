/**
 * Missions (issue 3a) applied to a `World`: the feature that feeds every shot to the current
 * mission (`src/missions.ts`) of this table's set (`src/mission-sets.ts`) and pays the awards.
 * Registered in `src/features/index.ts`; drawn by `src/render/missions.ts`.
 *
 * Rules as built:
 * - Every `world.shot` counts, also the magic sparkle's (a bullet: `ball` is null), except for the
 *   kinds only a ball makes (`combo`, `skillShot`). A sparkle never makes a ramp or a saucer.
 * - Missions 1 and 2: `POINTS.mission` (× level and any multiplier) and a full magic meter; with
 *   a sparkle in flight the meter fills as soon as it is gone.
 * - Mission 3: `POINTS.missionSet` and a multiball. The multiball starts at the next frame when
 *   `startMultiball` allows it and the first ball is off the plunger; until then it is owed (a
 *   held serve, a multiball still running, a level transition: it is carried to the next table).
 *   The set starts over at mission 1 when that multiball has ended (`world.multiballActive` back
 *   to false).
 * - Progress is kept when a ball is lost; a new table (next level, new game, dev jump) starts at
 *   mission 1. A new game also drops an owed multiball.
 */
import type { Feature } from './features';
import { missionSetFor } from './mission-sets';
import {
  createMissionState,
  currentMission,
  onEvent,
  resetMissions,
  restartSet,
  setDone,
  startAt,
  type Mission,
  type MissionResult,
  type MissionState,
} from './missions';
import { startMultiball } from './multiball';
import type { Source } from './scoring';
import type { Ball, World } from './world';

/** A "mission complete" banner. `points` were paid (after multipliers); `at` is world time. */
export interface MissionBanner {
  kind: 'mission' | 'set';
  title: string;
  points: number;
  at: number;
}

export interface MissionPlay {
  state: MissionState;
  /** This table's three missions. */
  set: readonly Mission[];
  banner: MissionBanner | null;
  /** A finished mission's full meter waits for the sparkle in flight to be gone. */
  chargeOwed: boolean;
  /** Mission 3 was done and its multiball has not started yet. */
  multiballOwed: boolean;
  /** The missions' multiball is running; the set restarts when it ends. */
  multiballRunning: boolean;
  /** Dev `?missiondone=1`: the next counted kind of shot finishes the current mission. */
  finishNext: boolean;
}

export const MISSION_BANNER_MS = 2600;
/** Mission awards do not fill the magic meter by points (`Source` decides only that): they fill it outright. */
const NO_METER: Source = 'bullet';

const plays = new WeakMap<World, MissionPlay>();

/** The mission state of `world` (made on first use). */
export function missionPlay(world: World): MissionPlay {
  let play = plays.get(world);
  if (!play) {
    play = {
      state: createMissionState(),
      set: missionSetFor(world.game.level),
      banner: null,
      chargeOwed: false,
      multiballOwed: false,
      multiballRunning: false,
      finishNext: false,
    };
    plays.set(world, play);
  }
  return play;
}

/** The mission being played on `world`, or null while a finished set waits for its multiball. */
export function activeMission(world: World): Mission | null {
  const play = missionPlay(world);
  return currentMission(play.state, play.set);
}

function fillMeter(world: World, play: MissionPlay): void {
  if (world.bullets.length > 0) {
    play.chargeOwed = true;
    return;
  }
  world.charge.value = world.charge.threshold;
  play.chargeOwed = false;
}

/** Starts the owed multiball once it can, with the player's ball off the plunger. */
function startOwedMultiball(world: World, play: MissionPlay): void {
  if (!play.multiballOwed || world.multiballActive || world.ballOnPlunger) return;
  if (world.game.status !== 'playing') return;
  if (!startMultiball(world)) return;
  play.multiballOwed = false;
  play.multiballRunning = true;
}

function award(world: World, play: MissionPlay, result: MissionResult, mission: Mission): void {
  if (result === 'progress') {
    // A spinner counts every half-turn and has its own sound.
    if (mission.goal.kind !== 'spinner') world.emit('missionProgress');
    return;
  }
  if (result === 'missionDone') {
    const { points } = world.score('mission', NO_METER);
    fillMeter(world, play);
    world.emit('missionDone');
    play.banner = { kind: 'mission', title: mission.title, points, at: world.time };
  } else if (result === 'allDone') {
    const { points } = world.score('missionSet', NO_METER);
    play.multiballOwed = true;
    world.emit('missionSetDone');
    play.banner = { kind: 'set', title: mission.title, points, at: world.time };
  }
}

function onShot(world: World, kind: string, id: string, ball: Ball | null): void {
  const play = missionPlay(world);
  const mission = currentMission(play.state, play.set);
  if (!mission) return;
  let result: MissionResult;
  if (play.finishNext && kind === mission.goal.kind) {
    play.finishNext = false;
    result = onEvent(play.state, play.set, kind, mission.goal.id ?? id, true, true);
  } else {
    result = onEvent(play.state, play.set, kind, id, ball !== null);
  }
  if (result !== 'none') award(world, play, result, mission);
}

function onStep(world: World): void {
  const play = missionPlay(world);
  if (play.chargeOwed) fillMeter(world, play);
  startOwedMultiball(world, play);
  if (play.multiballRunning && !world.multiballActive) {
    play.multiballRunning = false;
    restartSet(play.state);
  }
}

function onBuildLevel(world: World): void {
  const play = missionPlay(world);
  // A new game (as in src/scoring-extras.ts: level 1 with no points) drops an owed multiball; a
  // level change carries it to the new table.
  const newGame = world.game.level === 0 && world.game.score === 0;
  resetMissions(play.state);
  play.set = missionSetFor(world.game.level);
  play.banner = null;
  play.chargeOwed = false;
  play.multiballRunning = false;
  if (newGame) play.multiballOwed = false;
}

export const missions: Feature = { onBuildLevel, onShot, onStep };

/** Dev `?mission=N`: play mission N (1-3) of the current table. */
export function startOnMission(world: World, n: number): void {
  startAt(missionPlay(world).state, n - 1);
}

/** Dev `?missiondone=1`: the next shot of the current mission's kind finishes it. */
export function finishNextMission(world: World): void {
  missionPlay(world).finishNext = true;
}

/** True while a finished set waits for its multiball (to start, or to end). */
export function waitingForMultiball(world: World): boolean {
  return setDone(missionPlay(world).state);
}
