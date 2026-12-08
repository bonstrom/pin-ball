/** The six pony levels, in play order. Level N multiplies every hit by N. */
import type { Difficulty } from './difficulty';

export type PonySymbol = 'butterfly' | 'apple' | 'balloon' | 'diamond' | 'bolt' | 'star';

export interface Palette {
  /** Main coat colour. */
  coat: string;
  /** Mane colours, used for gradients and stripes. */
  mane: readonly string[];
  /** Highlight colour for lit elements, bullets and the door glow. */
  accent: string;
  /** Pale background tint of the playfield. */
  light: string;
  /** Dark tone for outlines and text. */
  dark: string;
}

export interface Level {
  pony: string;
  multiplier: number;
  /**
   * Level points (already multiplied) needed to open the door, or summon the final target, per
   * difficulty. Read them with `targetFor`. Easy is the game's original targets (commit `e5d8377`).
   * Normal and Hard are an educated guess from the autoplay bot's scoring rate with missions and
   * specials (2026-12-08): Normal is about 0.9 to 1.4 bot-minutes of play per level, rising level
   * by level; Hard is 1.5× Normal. Not tuned further: adjust them from play.
   */
  targets: Readonly<Record<Difficulty, number>>;
  palette: Palette;
  symbol: PonySymbol;
  /** The last level shows a final target instead of a door. */
  final: boolean;
  /**
   * The open door (or the final star) draws in a ball that has been flipped and is below it and
   * within `radius`: `strength` px/frame² of extra speed towards it each frame. Weaker on later
   * levels, so they are harder.
   */
  pull: { radius: number; strength: number };
}

export const LEVELS: readonly Level[] = [
  {
    pony: 'Buttercup',
    multiplier: 1,
    targets: { easy: 5000, normal: 12000, hard: 18000 },
    palette: { coat: '#fff3a8', mane: ['#ffb8d9', '#f79ac8'], accent: '#ff8fc4', light: '#fffbe8', dark: '#8a5a72' },
    symbol: 'butterfly',
    final: false,
    pull: { radius: 380, strength: 1 },
  },
  {
    pony: 'Cider',
    multiplier: 2,
    targets: { easy: 12000, normal: 40000, hard: 60000 },
    palette: { coat: '#ffbe6b', mane: ['#ffe9a0', '#f7d27a'], accent: '#e8434c', light: '#fff3e2', dark: '#7a4a24' },
    symbol: 'apple',
    final: false,
    pull: { radius: 270, strength: 0.7 },
  },
  {
    pony: 'Confetti',
    multiplier: 3,
    targets: { easy: 21000, normal: 80000, hard: 120000 },
    palette: { coat: '#ffb3dc', mane: ['#ff5fae', '#e0408f'], accent: '#4fc3f7', light: '#fff0f8', dark: '#8a2f63' },
    symbol: 'balloon',
    final: false,
    pull: { radius: 250, strength: 0.6 },
  },
  {
    pony: 'Crystal',
    multiplier: 4,
    targets: { easy: 32000, normal: 125000, hard: 190000 },
    palette: { coat: '#f7f7fb', mane: ['#7a5fc9', '#5b44a8'], accent: '#5ec8f2', light: '#f6f3ff', dark: '#46367f' },
    symbol: 'diamond',
    final: false,
    pull: { radius: 230, strength: 0.55 },
  },
  {
    pony: 'Gale',
    multiplier: 5,
    targets: { easy: 45000, normal: 140000, hard: 210000 },
    palette: {
      coat: '#9edcf7',
      mane: ['#ee4144', '#f37033', '#fdf6af', '#62bc4d', '#1e98d3', '#672f89'],
      accent: '#ee4144',
      light: '#eef9ff',
      dark: '#22577a',
    },
    symbol: 'bolt',
    final: false,
    pull: { radius: 160, strength: 0.4 },
  },
  {
    pony: 'Nova',
    multiplier: 6,
    targets: { easy: 60000, normal: 200000, hard: 300000 },
    palette: { coat: '#cfa6e8', mane: ['#2b3a8c', '#6b3fa0', '#ed4a9b'], accent: '#ed4a9b', light: '#f7f0ff', dark: '#3b2466' },
    symbol: 'star',
    final: true,
    pull: { radius: 170, strength: 0.45 },
  },
];

export const FINAL_LEVEL = LEVELS.length - 1;

/** The level points that open `level`'s door (or summon the final star) on `difficulty`. */
export function targetFor(level: Pick<Level, 'targets'>, difficulty: Difficulty): number {
  return level.targets[difficulty];
}
