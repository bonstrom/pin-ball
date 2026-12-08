/**
 * The only file that touches `localStorage`. Storage can be unavailable (privacy modes); the game
 * still works without it, so every access is wrapped. Later issues add their keys to `KEYS`.
 */

import { insert, parse, serialize, type Entry } from './high-scores';

export const KEYS = {
  /** The best score, as a number string. */
  highScore: 'pinball.highScore',
  /** The top-10 table, as JSON. */
  highScores: 'pinball.highScores',
  /** The initials last used, e.g. `ABC`. */
  initials: 'pinball.initials',
  /** '1' when all sound is muted. */
  muted: 'pinball.muted',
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

export function loadHighScore(): number {
  return Number(load(KEYS.highScore)) || 0;
}

export function saveHighScore(score: number): void {
  save(KEYS.highScore, String(score));
}

export function saveHighScores(table: readonly Entry[]): void {
  save(KEYS.highScores, serialize(table));
}

/**
 * The stored top-10 table. When there is none yet, the old single high score becomes one entry
 * without initials, and the table is stored at once so the carry-over happens only once.
 */
export function loadHighScores(): Entry[] {
  const table = parse(load(KEYS.highScores));
  if (table.length === 0) {
    const old = loadHighScore();
    if (old > 0) {
      insert(table, { initials: '', score: old, level: 0, won: false, date: '' });
      saveHighScores(table);
    }
  }
  return table;
}

/** The initials last used, or null. */
export function loadInitials(): string | null {
  return load(KEYS.initials);
}

export function saveInitials(initials: string): void {
  save(KEYS.initials, initials);
}
