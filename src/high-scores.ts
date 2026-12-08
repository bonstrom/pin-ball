/** The top-10 table: pure functions on one `Entry[]` passed in (issue 2b keeps one table per difficulty). */

export interface Entry {
  /** Up to three characters (A-Z and space); empty for a score carried over from the old single high score. */
  initials: string;
  score: number;
  /** Index into LEVELS of the level reached. */
  level: number;
  won: boolean;
  /** `YYYY-MM-DD`. */
  date: string;
}

export const TABLE_SIZE = 10;

/** True when `score` would make `table`: above 0, and the table has room or the score beats the last entry. */
export function qualifies(table: readonly Entry[], score: number): boolean {
  if (!(score > 0)) return false;
  return table.length < TABLE_SIZE || score > table[TABLE_SIZE - 1]!.score;
}

/**
 * Puts `entry` into `table` in place: best score first, the newest first among equal scores, cut to
 * 10. Returns its rank as a 0-based index, or -1 when it was cut off.
 */
export function insert(table: Entry[], entry: Entry): number {
  let at = table.findIndex((e) => e.score <= entry.score);
  if (at < 0) at = table.length;
  table.splice(at, 0, entry);
  table.length = Math.min(table.length, TABLE_SIZE);
  return at < TABLE_SIZE ? at : -1;
}

function toEntry(value: unknown): Entry | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.score !== 'number' || !Number.isFinite(v.score) || v.score <= 0) return null;
  return {
    initials: typeof v.initials === 'string' ? v.initials.toUpperCase().replace(/[^A-Z ]/g, '').slice(0, 3) : '',
    score: Math.floor(v.score),
    level: typeof v.level === 'number' && v.level >= 0 ? Math.floor(v.level) : 0,
    won: v.won === true,
    date: typeof v.date === 'string' ? v.date.slice(0, 10) : '',
  };
}

/** The table stored as JSON; missing, corrupt or odd data gives `[]` (bad entries are dropped). */
export function parse(json: string | null | undefined): Entry[] {
  if (!json) return [];
  try {
    const data: unknown = JSON.parse(json);
    if (!Array.isArray(data)) return [];
    const table: Entry[] = [];
    // Stored best first; inserting oldest-last keeps equal scores in stored order.
    for (const item of [...data].reverse()) {
      const entry = toEntry(item);
      if (entry) insert(table, entry);
    }
    return table;
  } catch {
    return [];
  }
}

export function serialize(table: readonly Entry[]): string {
  return JSON.stringify(table);
}

/** What the table shows for an entry without initials. */
export function shownInitials(entry: Pick<Entry, 'initials'>): string {
  return entry.initials.trim() === '' ? '---' : entry.initials.padEnd(3, ' ');
}
