/**
 * The only file that touches `localStorage`. Storage can be unavailable (privacy modes); the game
 * still works without it, so every access is wrapped. Later issues add their keys to `KEYS`.
 */

import { parseColorMode, type ColorMode } from './color-mode';
import { parseDifficulty, type Difficulty } from './difficulty';
import { insert, parseTables, serializeTables, type ScoreTables } from './high-scores';

export const KEYS = {
  /** The best score, as a number string. */
  highScore: 'pinball.highScore',
  /** The top-10 tables, one per difficulty, as JSON `{ easy, normal, hard }` (a single array before issue 2b). */
  highScores: 'pinball.highScores',
  /** The initials last used, e.g. `ABC`. */
  initials: 'pinball.initials',
  /** '1' when all sound is muted. */
  muted: 'pinball.muted',
  /** The difficulty last picked: `easy`, `normal` or `hard`. */
  difficulty: 'pinball.difficulty',
  /** The colour mode the player picked: `light` or `dark`; missing = follow the device (issue 4a). */
  colorMode: 'pinball.colorMode',
} as const;

/** The stored string, or null when missing or storage is unavailable. */
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore: the value just won't persist.
  }
}

/** The best score from before the top-10 tables. Only read, by the migration in `loadHighScores`. */
export function loadHighScore(): number {
  return Number(load(KEYS.highScore)) || 0;
}

export function saveHighScore(score: number): void {
  save(KEYS.highScore, String(score));
}

export function saveHighScores(tables: ScoreTables): void {
  save(KEYS.highScores, serializeTables(tables));
}

/**
 * The stored top-10 tables, one per difficulty. Migration, run until the three tables are stored
 * and never again: issue 1e's single table moves to Normal; when no scores are stored at all, the
 * old single best score (`pinball.highScore`) becomes one Normal entry without initials. The
 * result is stored at once in the new format (even when empty), so the migration runs exactly once.
 * Normal, because until issue 5a Normal has the targets those scores were made on.
 */
export function loadHighScores(): ScoreTables {
  const { tables, format } = parseTables(load(KEYS.highScores));
  if (format === 'tables') return tables;
  if (tables.normal.length === 0) {
    const old = loadHighScore();
    if (old > 0) insert(tables.normal, { initials: '', score: old, level: 0, won: false, date: '' });
  }
  saveHighScores(tables);
  return tables;
}

/** The difficulty last picked; Normal the first time or for anything unknown. */
export function loadDifficulty(): Difficulty {
  return parseDifficulty(load(KEYS.difficulty));
}

export function saveDifficulty(difficulty: Difficulty): void {
  save(KEYS.difficulty, difficulty);
}

/** The initials last used, or null. */
export function loadInitials(): string | null {
  return load(KEYS.initials);
}

export function saveInitials(initials: string): void {
  save(KEYS.initials, initials);
}

/** The colour mode the player picked, or null (nothing saved, or an unknown value): follow the device. */
export function loadColorMode(): ColorMode | null {
  return parseColorMode(load(KEYS.colorMode));
}

export function saveColorMode(mode: ColorMode): void {
  save(KEYS.colorMode, mode);
}
