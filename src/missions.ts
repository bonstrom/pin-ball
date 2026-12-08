/**
 * Missions (issue 3a), the pure rules. Each pony has three missions (`src/mission-sets.ts`),
 * played one at a time in a fixed order. A mission is data: a goal (`count` shots of one `kind`,
 * optionally of one element `id`) and its award. `onEvent` advances only the current mission.
 *
 * After the third mission the set is done (`index === MISSIONS_PER_SET`) and waits: the feature in
 * `src/missions-feature.ts` starts the multiball and calls `restartSet` once it has ended.
 */

/**
 * What a mission counts, as reported by `world.shot(kind, id)`:
 * - `ramp` (id = ramp id), `saucer` (saucer id), `mover` (mover id): one per ramp made, capture, hit;
 * - `spinner` (spinner id): one per half-turn;
 * - `bank` (bank index, '0'...): one per completed bank of drop targets;
 * - `bumper`, `rollover` (index on the table): one per hit;
 * - `combo` (the step, '2'...'5'): a chain reaching that step; `skillShot` (no id).
 */
export type GoalKind = 'ramp' | 'spinner' | 'saucer' | 'mover' | 'bank' | 'bumper' | 'rollover' | 'combo' | 'skillShot';

export const GOAL_KINDS: readonly GoalKind[] = ['ramp', 'spinner', 'saucer', 'mover', 'bank', 'bumper', 'rollover', 'combo', 'skillShot'];

/** Kinds a magic sparkle (a bullet) never makes; every other kind counts from a sparkle too. */
export const BALL_ONLY_KINDS: readonly GoalKind[] = ['combo', 'skillShot'];

export interface Goal {
  kind: GoalKind;
  /** Only shots at this element count (a ramp, saucer, spinner or mover id; a bank or bumper index; a combo step). */
  id?: string;
  count: number;
}

/** `points`: `POINTS.mission`, plus a full magic meter. `multiball`: `POINTS.missionSet` and a multiball. */
export type Award = 'points' | 'multiball';

export interface Mission {
  /** Short and pony-flavoured; at most `MAX_TITLE` characters (the HUD slot). */
  title: string;
  goal: Goal;
  award: Award;
}

export const MISSIONS_PER_SET = 3;
export const MAX_TITLE = 18;

export interface MissionState {
  /** The current mission, 0..2; `MISSIONS_PER_SET` while a finished set waits for its multiball to end. */
  index: number;
  /** Shots counted towards the current mission. */
  progress: number;
  /** Full sets finished on this level (counted when the third mission is done). */
  completedSets: number;
}

/** What one event did: nothing, a step of progress, a mission done, or the third one (the set) done. */
export type MissionResult = 'none' | 'progress' | 'missionDone' | 'allDone';

export function createMissionState(): MissionState {
  return { index: 0, progress: 0, completedSets: 0 };
}

/** The mission being played, or null while a finished set waits. */
export function currentMission(state: MissionState, set: readonly Mission[]): Mission | null {
  return state.index < set.length ? set[state.index]! : null;
}

/** A shot counts for `goal`: same kind, the right element (if one is named), and a ball made it unless any shooter may. */
export function matches(goal: Goal, kind: string, id: string, byBall = true): boolean {
  if (goal.kind !== kind) return false;
  if (goal.id !== undefined && goal.id !== id) return false;
  return byBall || !BALL_ONLY_KINDS.includes(goal.kind);
}

/**
 * Feeds one shot to the current mission. Returns `progress` for a counted shot, `missionDone` when
 * it finishes mission 1 or 2 (the next one starts), `allDone` when it finishes the last one (the
 * set then waits: see `restartSet`). `finishNow` completes the current mission on any matching kind
 * (the dev setting `?missiondone=1`).
 */
export function onEvent(
  state: MissionState,
  set: readonly Mission[],
  kind: string,
  id: string,
  byBall = true,
  finishNow = false,
): MissionResult {
  const mission = currentMission(state, set);
  if (!mission || !matches(mission.goal, kind, id, byBall)) return 'none';
  state.progress = finishNow ? mission.goal.count : state.progress + 1;
  if (state.progress < mission.goal.count) return 'progress';
  state.index += 1;
  state.progress = 0;
  if (state.index < set.length) return 'missionDone';
  state.completedSets += 1;
  return 'allDone';
}

/** True while a finished set waits for its multiball to end. */
export function setDone(state: MissionState): boolean {
  return state.index >= MISSIONS_PER_SET;
}

/** Starts a finished set over at mission 1 (after its multiball). */
export function restartSet(state: MissionState): void {
  if (!setDone(state)) return;
  state.index = 0;
  state.progress = 0;
}

/** Back to mission 1 with nothing done: a new level or a new game. */
export function resetMissions(state: MissionState): void {
  state.index = 0;
  state.progress = 0;
  state.completedSets = 0;
}

/** Dev `?mission=N`: start on mission `index` (0-based) with no progress. */
export function startAt(state: MissionState, index: number): void {
  state.index = Math.max(0, Math.min(MISSIONS_PER_SET - 1, Math.floor(index)));
  state.progress = 0;
}
