/**
 * Skill shot rules (issue 1d), pure. When a ball is served, one rollover lane is lit; hitting it
 * with that ball before it touches a flipper and within `SKILL_SHOT.windowMs` of the launch wins
 * the skill shot. A flipper touch or the timeout ends the chance. A ball-saver re-serve gets none.
 */
import { SKILL_SHOT } from './config';

export interface SkillShot {
  /** Index of the lit rollover, or null when there is no chance (no rollovers, re-serve, over). */
  lane: number | null;
  /** World time of the launch; null while the ball is still on the plunger. */
  launchedAt: number | null;
}

export const NO_SKILL_SHOT: SkillShot = { lane: null, launchedAt: null };

/**
 * The lane lit for the `serve`-th ball (0-based) on a table with `lanes` rollovers: the lanes take
 * turns ball by ball; a table with one rollover always uses it; none gives null.
 */
export function litLane(serve: number, lanes: number): number | null {
  if (lanes <= 0) return null;
  return ((serve % lanes) + lanes) % lanes;
}

/** A new chance for a served ball; `saved` (ball-saver re-serve) gives none. */
export function offerSkillShot(serve: number, lanes: number, saved: boolean): SkillShot {
  return { lane: saved ? null : litLane(serve, lanes), launchedAt: null };
}

export function isOpen(shot: SkillShot): boolean {
  return shot.lane !== null;
}

/** Ends the chance (flipper touch, timeout, ball lost). */
export function closeSkillShot(shot: SkillShot): void {
  shot.lane = null;
  shot.launchedAt = null;
}

/**
 * Updates the chance once per frame: `onPlunger` = the ball sits in the plunger lane at rest
 * height (a weak launch that rolls back starts the clock again), `flipped` = it has touched a
 * flipper. Closes the chance on a flipper touch or when the window has run out.
 */
export function updateSkillShot(shot: SkillShot, time: number, onPlunger: boolean, flipped: boolean): void {
  if (!isOpen(shot)) return;
  if (flipped) return closeSkillShot(shot);
  if (onPlunger) {
    shot.launchedAt = null;
    return;
  }
  shot.launchedAt ??= time;
  if (time - shot.launchedAt > SKILL_SHOT.windowMs) closeSkillShot(shot);
}

/**
 * The served ball rolled over lane `lane` at `time`. Returns true (and closes the chance) when
 * that wins the skill shot. Other lanes leave the chance open.
 */
export function hitLane(shot: SkillShot, lane: number, time: number, flipped: boolean): boolean {
  if (!isOpen(shot) || flipped || lane !== shot.lane) return false;
  if (shot.launchedAt !== null && time - shot.launchedAt > SKILL_SHOT.windowMs) {
    closeSkillShot(shot);
    return false;
  }
  closeSkillShot(shot);
  return true;
}
