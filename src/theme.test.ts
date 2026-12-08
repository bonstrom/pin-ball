import { describe, expect, it } from 'vitest';
import type { ColorMode } from './color-mode';
import { LEVELS } from './levels';
import { contrast, luminance, themeFor } from './theme';
import before from './__snapshots__/theme-light.json';

/** The middle stop of the pearly ball (`drawBall` in src/render/kit.ts). */
const BALL = '#c9c2de';
const MODES: ColorMode[] = ['light', 'dark'];

describe('themeFor', () => {
  it('light mode keeps every colour it had before issue 4a', () => {
    LEVELS.forEach((level, i) => {
      const now = themeFor(level, 'light') as unknown as Record<string, unknown>;
      const old = (before as Record<string, unknown>[])[i]!;
      for (const key of Object.keys(old)) expect(now[key], `${level.pony} ${key}`).toEqual(old[key]);
      expect(themeFor(level)).toEqual(themeFor(level, 'light'));
    });
  });

  it.each(MODES)('%s: text reads on the table, the HUD and the cards (contrast at least 4.5)', (mode) => {
    for (const level of LEVELS) {
      const t = themeFor(level, mode);
      for (const bg of [t.bgTop, t.bgBottom, t.hud, t.card]) {
        expect(contrast(t.text, bg), `${level.pony} text on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  // Light mode is the pastel look as it was (pastel on pastel, by design), so the parts are only
  // held to a contrast in the night look, where they must glow against the dark table.
  it('dark: walls, bumpers, targets, rollovers, paddles and the ball stand out (contrast at least 3)', () => {
    for (const level of LEVELS) {
      const t = themeFor(level, 'dark');
      const parts = { ...Object.fromEntries(t.walls.map((w, i) => [`wall${i}`, w])), bumper: t.bumper, target: t.target, rollover: t.rollover, paddle: t.paddle, ball: BALL };
      for (const [name, color] of Object.entries(parts)) {
        for (const bg of [t.bgTop, t.bgBottom]) expect(contrast(color, bg), `${level.pony} ${name} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('dark keeps the pastel parts (lightened only where they would not stand out) and darkens the table', () => {
    const lifted: string[] = [];
    for (const level of LEVELS) {
      const light = themeFor(level, 'light');
      const dark = themeFor(level, 'dark');
      const parts = (t: typeof light) => [...t.walls, t.bumper, t.target, t.rollover, t.paddle];
      parts(dark).forEach((color, i) => {
        const before = parts(light)[i]!;
        if (color === before) return;
        // Lightened: brighter than before, and only because the colour as it was is too dark.
        expect(luminance(color)).toBeGreaterThan(luminance(before));
        expect(Math.min(contrast(before, dark.bgTop), contrast(before, dark.bgBottom))).toBeLessThan(3);
        lifted.push(`${level.pony} ${before} -> ${color}`);
      });
      for (const key of ['bumperRing', 'sling', 'accent', 'magic'] as const) expect(dark[key]).toBe(light[key]);
      expect(contrast(dark.bgTop, '#000000')).toBeLessThan(contrast(light.bgTop, '#000000'));
      expect(dark.mode).toBe('dark');
    }
    // Few parts need it: six walls of Crystal, Gale and Nova (listed in the Phase Summary of issue 4a).
    expect(lifted.length).toBeLessThanOrEqual(6);
  });
});
