/**
 * The top-10 tables: pure functions on one `Entry[]` passed in, and one table per difficulty
 * (issue 2b) stored together as `{ easy: Entry[], normal: Entry[], hard: Entry[] }`.
 */
import { DIFFICULTY_IDS, type Difficulty } from './difficulty';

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

/** A table from parsed JSON: anything but an array gives `[]`; bad entries are dropped. */
function toTable(data: unknown): Entry[] {
  if (!Array.isArray(data)) return [];
  const table: Entry[] = [];
  // Stored best first; inserting oldest-last keeps equal scores in stored order.
  for (const item of [...data].reverse()) {
    const entry = toEntry(item);
    if (entry) insert(table, entry);
  }
  return table;
}

/** The table stored as JSON; missing, corrupt or odd data gives `[]` (bad entries are dropped). */
export function parse(json: string | null | undefined): Entry[] {
  if (!json) return [];
  try {
    return toTable(JSON.parse(json));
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

/** One top-10 table per difficulty. */
export type ScoreTables = Record<Difficulty, Entry[]>;

export const emptyTables = (): ScoreTables => ({ easy: [], normal: [], hard: [] });

/**
 * What `parseTables` found: `tables` (the three tables of issue 2b), `single` (issue 1e's one table,
 * moved to Normal) or `none` (missing or corrupt: three empty tables).
 */
export type StoredFormat = 'tables' | 'single' | 'none';

/**
 * The tables stored as JSON. Accepts issue 1e's single array too and moves it to `normal`, with
 * its migrated blank-initials entry, so nothing is lost.
 */
export function parseTables(json: string | null | undefined): { tables: ScoreTables; format: StoredFormat } {
  const tables = emptyTables();
  if (!json) return { tables, format: 'none' };
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { tables, format: 'none' };
  }
  if (Array.isArray(data)) {
    tables.normal = toTable(data);
    return { tables, format: 'single' };
  }
  if (typeof data !== 'object' || data === null) return { tables, format: 'none' };
  const stored = data as Record<string, unknown>;
  if (!DIFFICULTY_IDS.some((d) => Array.isArray(stored[d]))) return { tables, format: 'none' };
  for (const d of DIFFICULTY_IDS) tables[d] = toTable(stored[d]);
  return { tables, format: 'tables' };
}

export function serializeTables(tables: ScoreTables): string {
  return JSON.stringify({ easy: tables.easy, normal: tables.normal, hard: tables.hard });
}
