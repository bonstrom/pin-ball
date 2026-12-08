/**
 * The three missions of each pony (issue 3a), indexed like `LAYOUTS` and `LEVELS`. Each goal names
 * elements of that table (ids from `src/layouts.ts`; `src/mission-sets.test.ts` checks they exist).
 *
 * Sized with the autoplay bot (30 bot-minutes per table, seeds 7, 99 and 12345; rates per minute
 * in the Phase Summary of `plans/pinball-upgrade/3a-missions.md`): each mission takes the bot
 * about 1 to 2.5 minutes, a full set about 4 to 6. Later tables ask for named shots and combos.
 * Missions 1 and 2 award points and a full magic meter; mission 3 starts the multiball.
 */
import type { Mission } from './missions';

export const MISSION_SETS: readonly (readonly Mission[])[] = [
  // Buttercup: the guide's "saucer ×2", "bank ×1", "ramp ×2".
  [
    { title: 'Buttercup Nap', goal: { kind: 'saucer', id: 'side-saucer', count: 2 }, award: 'points' },
    { title: 'Petal Drop', goal: { kind: 'bank', count: 1 }, award: 'points' },
    { title: 'Over the Meadow', goal: { kind: 'ramp', id: 'left-ramp', count: 2 }, award: 'multiball' },
  ],
  // Cider
  [
    { title: 'Apple Bobbing', goal: { kind: 'mover', id: 'middle', count: 6 }, award: 'points' },
    { title: 'Cider Press', goal: { kind: 'spinner', id: 'lane', count: 40 }, award: 'points' },
    { title: 'Orchard Run', goal: { kind: 'ramp', id: 'right-ramp', count: 2 }, award: 'multiball' },
  ],
  // Confetti
  [
    { title: 'Pop the Balloons', goal: { kind: 'bumper', count: 20 }, award: 'points' },
    { title: 'Party Crashers', goal: { kind: 'mover', id: 'left-mover', count: 5 }, award: 'points' },
    { title: 'Confetti Cannon', goal: { kind: 'ramp', id: 'right-ramp', count: 3 }, award: 'multiball' },
  ],
  // Crystal
  [
    { title: 'Gem Collector', goal: { kind: 'bank', count: 4 }, award: 'points' },
    { title: 'Crystal Cave', goal: { kind: 'saucer', id: 'gem-saucer', count: 3 }, award: 'points' },
    { title: 'Prism Climb', goal: { kind: 'ramp', id: 'left-ramp', count: 2 }, award: 'multiball' },
  ],
  // Gale
  [
    { title: 'Whirlwind', goal: { kind: 'spinner', id: 'orbit', count: 40 }, award: 'points' },
    { title: 'Gust Chain', goal: { kind: 'combo', id: '3', count: 2 }, award: 'points' },
    { title: 'Ride the Storm', goal: { kind: 'ramp', id: 'loop-ramp', count: 2 }, award: 'multiball' },
  ],
  // Nova: the guide's "3-combo ×2" and "left ramp ×3".
  [
    { title: 'Shooting Stars', goal: { kind: 'combo', id: '3', count: 2 }, award: 'points' },
    { title: 'Star Catcher', goal: { kind: 'saucer', id: 'star-saucer', count: 2 }, award: 'points' },
    { title: 'Nova Rising', goal: { kind: 'ramp', id: 'left-ramp', count: 3 }, award: 'multiball' },
  ],
];

/** The mission set of level `level` (0-based). */
export function missionSetFor(level: number): readonly Mission[] {
  return MISSION_SETS[level] ?? MISSION_SETS[0]!;
}
