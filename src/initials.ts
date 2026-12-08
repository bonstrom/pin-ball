/** The three-letter entry: pure state and actions, plus where the entry card's parts sit (shared by drawing and touch). */

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ ';
export const INITIALS_LENGTH = 3;

export interface InitialsState {
  letters: string[];
  cursor: number;
}

/** Starts from the saved initials (A-Z and space), or `AAA` the first time. */
export function createInitials(saved?: string | null): InitialsState {
  const ok = typeof saved === 'string' && /^[A-Z ]{1,3}$/.test(saved) && saved.trim() !== '';
  const letters = (ok ? saved.padEnd(INITIALS_LENGTH, ' ') : 'AAA').split('');
  return { letters, cursor: 0 };
}

export const initialsText = (s: InitialsState) => s.letters.join('');

/** Types `letter` (A-Z or space, any case) at the cursor and moves on, staying on the last place. Returns whether it was accepted. */
export function type(s: InitialsState, letter: string): boolean {
  const l = letter.toUpperCase();
  if (l.length !== 1 || !ALPHABET.includes(l)) return false;
  s.letters[s.cursor] = l;
  s.cursor = Math.min(INITIALS_LENGTH - 1, s.cursor + 1);
  return true;
}

function step(s: InitialsState, by: number): void {
  const i = ALPHABET.indexOf(s.letters[s.cursor]!);
  s.letters[s.cursor] = ALPHABET[(i + by + ALPHABET.length) % ALPHABET.length]!;
}

/** The next letter (wraps from space to A). */
export const up = (s: InitialsState): void => step(s, 1);
/** The previous letter (wraps from A to space). */
export const down = (s: InitialsState): void => step(s, -1);
export const left = (s: InitialsState): void => void (s.cursor = Math.max(0, s.cursor - 1));
export const right = (s: InitialsState): void => void (s.cursor = Math.min(INITIALS_LENGTH - 1, s.cursor + 1));

/** Blanks the letter at the cursor; when it is blank already, steps left first. */
export function backspace(s: InitialsState): void {
  if (s.letters[s.cursor] === ' ') s.cursor = Math.max(0, s.cursor - 1);
  s.letters[s.cursor] = ' ';
}

/**
 * Where the entry card's parts sit, in table coordinates (the card is centred on the playfield).
 * Everything a finger can hit lies above `TOUCH.flipperZoneY`.
 */
export const ENTRY_LAYOUT = {
  /** Centre x of letter column `i`. */
  columnX: (i: number) => 277.5 + (i - 1) * 90,
  /** Half the width of a column's tap zone. */
  columnHalfWidth: 40,
  upY: 195,
  letterY: 255,
  downY: 315,
  /** Arrow tap zones reach this far above and below their centre. */
  arrowHalfHeight: 25,
  ok: { x: 277.5, y: 372, w: 120, h: 44 },
} as const;
