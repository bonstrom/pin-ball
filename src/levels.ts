/** The six pony levels, in play order. Level N multiplies every hit by N. */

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
  /** Level points (already multiplied) needed to open the door, or summon the final target. */
  target: number;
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
    pony: 'Fluttershy',
    multiplier: 1,
    target: 5000,
    palette: { coat: '#fff3a8', mane: ['#ffb8d9', '#f79ac8'], accent: '#ff8fc4', light: '#fffbe8', dark: '#8a5a72' },
    symbol: 'butterfly',
    final: false,
    pull: { radius: 380, strength: 1 },
  },
  {
    pony: 'Applejack',
    multiplier: 2,
    target: 12000,
    palette: { coat: '#ffbe6b', mane: ['#ffe9a0', '#f7d27a'], accent: '#e8434c', light: '#fff3e2', dark: '#7a4a24' },
    symbol: 'apple',
    final: false,
    pull: { radius: 270, strength: 0.7 },
  },
  {
    pony: 'Pinkie Pie',
    multiplier: 3,
    target: 21000,
    palette: { coat: '#ffb3dc', mane: ['#ff5fae', '#e0408f'], accent: '#4fc3f7', light: '#fff0f8', dark: '#8a2f63' },
    symbol: 'balloon',
    final: false,
    pull: { radius: 250, strength: 0.6 },
  },
  {
    pony: 'Rarity',
    multiplier: 4,
    target: 32000,
    palette: { coat: '#f7f7fb', mane: ['#7a5fc9', '#5b44a8'], accent: '#5ec8f2', light: '#f6f3ff', dark: '#46367f' },
    symbol: 'diamond',
    final: false,
    pull: { radius: 230, strength: 0.55 },
  },
  {
    pony: 'Rainbow Dash',
    multiplier: 5,
    target: 45000,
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
    pony: 'Twilight Sparkle',
    multiplier: 6,
    target: 60000,
    palette: { coat: '#cfa6e8', mane: ['#2b3a8c', '#6b3fa0', '#ed4a9b'], accent: '#ed4a9b', light: '#f7f0ff', dark: '#3b2466' },
    symbol: 'star',
    final: true,
    pull: { radius: 170, strength: 0.45 },
  },
];

export const FINAL_LEVEL = LEVELS.length - 1;
