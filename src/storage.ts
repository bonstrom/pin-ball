/**
 * The only file that touches `localStorage`. Storage can be unavailable (privacy modes); the game
 * still works without it, so every access is wrapped. Later issues add their keys to `KEYS`.
 */

export const KEYS = {
  /** The best score, as a number string. */
  highScore: 'pinball.highScore',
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
