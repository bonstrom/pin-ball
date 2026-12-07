/** Pastel colour theme for a level, derived from its pony palette. */
import type { Level } from './levels';
import type { SymbolKind } from './symbols';
import type { BumperStyle } from './table';

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

function parse(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Linear mix of two #rrggbb colours: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return `#${hex(r1 + (r2 - r1) * t)}${hex(g1 + (g2 - g1) * t)}${hex(b1 + (b2 - b1) * t)}`;
}

export const rgba = (color: string, alpha: number) => {
  const [r, g, b] = parse(color);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export interface Theme {
  bgTop: string;
  bgBottom: string;
  /** Wall colours; consecutive wall chains cycle through them (Rainbow Dash gets rainbow walls). */
  walls: string[];
  outline: string;
  bumper: string;
  bumperRing: string;
  sling: string;
  target: string;
  rollover: string;
  paddle: string;
  accent: string;
  /** Glow colour for the open door and the charge meter when full. */
  magic: string;
  text: string;
  hud: string;
}

export function themeFor(level: Level): Theme {
  const { coat, mane, accent, light, dark } = level.palette;
  return {
    bgTop: mix(light, '#ffffff', 0.3),
    bgBottom: mix(light, coat, 0.45),
    walls: mane.map((m) => mix(m, dark, 0.15)),
    outline: mix(dark, '#ffffff', 0.15),
    bumper: accent,
    bumperRing: mix(mane[0]!, dark, 0.1),
    sling: mix(mane[mane.length - 1]!, dark, 0.05),
    target: mix(accent, dark, 0.1),
    rollover: mix(mane[0]!, '#ffffff', 0.1),
    paddle: mix(coat, dark, 0.12),
    accent,
    magic: mix(accent, '#ffffff', 0.25),
    text: dark,
    hud: mix(light, '#ffffff', 0.5),
  };
}

export const BUMPER_SYMBOL: Record<BumperStyle, SymbolKind> = {
  flower: 'flower',
  apple: 'apple',
  balloon: 'balloon',
  gem: 'diamond',
  cloud: 'bolt',
  star: 'star',
};
