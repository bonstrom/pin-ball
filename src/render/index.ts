/**
 * The registered drawing modules (see `src/render/hooks.ts`), in drawing order. A later issue adds
 * one import and one entry, e.g.
 *   import { toysDrawing } from './toys';
 *   const DRAWINGS: Drawing[] = [toysDrawing];
 */
import { muteDrawing } from './music';
import { collectHooks, type Drawing, type DrawHooks } from './hooks';
import { rampsDrawing } from './ramps';
import { toysDrawing } from './toys';
import { multiballDrawing } from './multiball';
import { scoringExtrasDrawing } from './scoring-extras';
import { highScoresDrawing } from './high-scores';
import { difficultyDrawing } from './difficulty';
import { missionsDrawing } from './missions';
import { SPECIAL_DRAWINGS } from './specials/index';
import { winBonusDrawing } from './win-bonus';
import { colorModeDrawing } from './color-mode';

const DRAWINGS: Drawing[] = [
  rampsDrawing,
  toysDrawing,
  multiballDrawing,
  scoringExtrasDrawing,
  highScoresDrawing,
  muteDrawing,
  difficultyDrawing,
  missionsDrawing,
  ...SPECIAL_DRAWINGS,
  winBonusDrawing,
  colorModeDrawing,
];

/** The hook arrays the renderer runs: `backdrop`, `underBall`, `overBall`, `hud`, `cards`. */
export const DRAW_HOOKS: DrawHooks = collectHooks(DRAWINGS);
export const { backdrop, underBall, overBall, hud, cards } = DRAW_HOOKS;
