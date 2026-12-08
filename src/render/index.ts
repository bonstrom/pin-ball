/**
 * The registered drawing modules (see `src/render/hooks.ts`), in drawing order. A later issue adds
 * one import and one entry, e.g.
 *   import { toysDrawing } from './toys';
 *   const DRAWINGS: Drawing[] = [toysDrawing];
 */
import { collectHooks, type Drawing, type DrawHooks } from './hooks';
import { multiballDrawing } from './multiball';

const DRAWINGS: Drawing[] = [
  multiballDrawing,
];

/** The hook arrays the renderer runs: `backdrop`, `underBall`, `overBall`, `hud`, `cards`. */
export const DRAW_HOOKS: DrawHooks = collectHooks(DRAWINGS);
export const { backdrop, underBall, overBall, hud, cards } = DRAW_HOOKS;
