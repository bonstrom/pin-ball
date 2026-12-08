/** Colour theme for a level, derived from its pony palette: pastel by day, a deep night look in dark mode. */
import type { ColorMode } from './color-mode';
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

/** WCAG 2 relative luminance of a #rrggbb colour (0 black .. 1 white). */
export function luminance(color: string): number {
  const [r, g, b] = parse(color).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio of two #rrggbb colours (1 .. 21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export interface Theme {
  /** Which look this is (issue 4a). */
  mode: ColorMode;
  bgTop: string;
  bgBottom: string;
  /** Wall colours; consecutive wall chains cycle through them (Gale gets rainbow walls). */
  walls: string[];
  /** Edges and cast shadows of raised parts. */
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
  // Roles added by issue 4a: colours the renderer used to write by hand. The light values are
  // exactly what it drew before, so light mode is unchanged.
  /** Shading sunk into the table (plunger lane, rim, vignette); was the palette's `dark`. */
  shadow: string;
  /** Light falling on the table itself (centre halo, glass sheen, lane studs); was white. */
  highlight: string;
  /** The face of the cards, banners and buttons; was white. */
  card: string;
  /** The soft outline drawn around text so it reads on the table; was white. */
  textHalo: string;
  /** The castle's stone (towers and the wall around the door). */
  stone: string;
  /** The cabinet around the playfield (under its mane stripes). */
  cabinet: string;
  /** The bottom of the HUD panel's gradient (the top is `hud`). */
  hudBottom: string;
  /** How strongly the clouds painted on the table show (0..1). */
  clouds: number;
  /** The empty track of the progress bars; was the outline. */
  groove: string;
  /** Clear plastic over the table: the floor of the raised rails; was the HUD colour. */
  plastic: string;
}

/** The night sky the dark backgrounds are mixed towards. */
const NIGHT = '#0d0b1a';
const WHITE = '#ffffff';
const BLACK = '#000000';

/**
 * `color`, lightened towards white just enough to stand out (contrast at least `min`) against
 * every colour of `backgrounds`: a pastel part on a night table that is too dark to glow.
 */
function lift(color: string, backgrounds: readonly string[], min = 3): string {
  for (let t = 0; t <= 1; t += 0.05) {
    const lifted = mix(color, WHITE, t);
    if (backgrounds.every((bg) => contrast(lifted, bg) >= min)) return lifted;
  }
  return WHITE;
}

/** The colour of text on `level`'s table in `mode` (the card announcing the next level uses it). */
export function textFor(level: Level, mode: ColorMode): string {
  return themeFor(level, mode).text;
}

export function themeFor(level: Level, mode: ColorMode = 'light'): Theme {
  const { coat, mane, accent, light, dark } = level.palette;
  // Parts that keep their pastel colours in both modes: walls, bumpers, targets, paddles, glows.
  const pastel = {
    walls: mane.map((m) => mix(m, dark, 0.15)),
    bumper: accent,
    bumperRing: mix(mane[0]!, dark, 0.1),
    sling: mix(mane[mane.length - 1]!, dark, 0.05),
    target: mix(accent, dark, 0.1),
    rollover: mix(mane[0]!, WHITE, 0.1),
    paddle: mix(coat, dark, 0.12),
    accent,
    magic: mix(accent, WHITE, 0.25),
  };
  if (mode === 'light') {
    const hud = mix(light, WHITE, 0.5);
    return {
      mode,
      bgTop: mix(light, WHITE, 0.3),
      bgBottom: mix(light, coat, 0.45),
      ...pastel,
      outline: mix(dark, WHITE, 0.15),
      text: dark,
      hud,
      shadow: dark,
      highlight: WHITE,
      card: WHITE,
      textHalo: WHITE,
      stone: mix(coat, WHITE, 0.55),
      cabinet: mix(coat, dark, 0.18),
      hudBottom: mix(hud, coat, 0.35),
      clouds: 0.55,
      groove: mix(dark, WHITE, 0.15),
      plastic: hud,
    };
  }
  // Night: deep backgrounds tinted with the pony's dark colour, light text, dimmed highlights.
  const bgTop = mix(dark, NIGHT, 0.55);
  const bgBottom = mix(dark, NIGHT, 0.75);
  const hud = mix(dark, NIGHT, 0.7);
  const glow = (color: string) => lift(color, [bgTop, bgBottom]);
  return {
    mode,
    bgTop,
    bgBottom,
    ...pastel,
    walls: pastel.walls.map(glow),
    bumper: glow(pastel.bumper),
    target: glow(pastel.target),
    rollover: glow(pastel.rollover),
    paddle: glow(pastel.paddle),
    outline: mix(dark, NIGHT, 0.85),
    text: mix(light, WHITE, 0.3),
    hud,
    shadow: mix(dark, BLACK, 0.85),
    highlight: mix(light, bgTop, 0.65),
    card: mix(dark, NIGHT, 0.62),
    textHalo: mix(dark, NIGHT, 0.8),
    stone: mix(coat, dark, 0.5),
    cabinet: mix(dark, NIGHT, 0.45),
    hudBottom: mix(hud, coat, 0.1),
    clouds: 0.07,
    groove: mix(light, WHITE, 0.3),
    plastic: mix(light, bgTop, 0.8),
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
