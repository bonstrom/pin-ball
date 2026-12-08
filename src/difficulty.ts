/**
 * Easy, Normal and Hard (issue 2b). The difficulty changes only the level targets (see `targetFor`
 * in `src/levels.ts`); it is picked before a game and cannot change during one.
 */

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface DifficultyInfo {
  id: Difficulty;
  label: string;
  /** One letter for the HUD tag. */
  tag: string;
}

/** In picker and tab order. */
export const DIFFICULTIES: readonly DifficultyInfo[] = [
  { id: 'easy', label: 'Easy', tag: 'E' },
  { id: 'normal', label: 'Normal', tag: 'N' },
  { id: 'hard', label: 'Hard', tag: 'H' },
];

export const DIFFICULTY_IDS: readonly Difficulty[] = DIFFICULTIES.map((d) => d.id);

/** The difficulty of a new player, and of anything unknown. */
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

/** A stored or typed value as a difficulty; anything unknown gives `'normal'`. */
export function parseDifficulty(value: unknown): Difficulty {
  return DIFFICULTY_IDS.includes(value as Difficulty) ? (value as Difficulty) : DEFAULT_DIFFICULTY;
}

export const infoOf = (d: Difficulty): DifficultyInfo => DIFFICULTIES[DIFFICULTY_IDS.indexOf(d)]!;

/** The next difficulty in order, wrapping from Hard to Easy. */
export function next(d: Difficulty): Difficulty {
  return DIFFICULTY_IDS[(DIFFICULTY_IDS.indexOf(d) + 1) % DIFFICULTY_IDS.length]!;
}

/** The previous difficulty in order, wrapping from Easy to Hard. */
export function previous(d: Difficulty): Difficulty {
  return DIFFICULTY_IDS[(DIFFICULTY_IDS.indexOf(d) + DIFFICULTY_IDS.length - 1) % DIFFICULTY_IDS.length]!;
}
