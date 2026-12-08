/**
 * Where the start card and the end cards (game over, win) put their parts, in table coordinates
 * (issue 2b). Shared by the drawing (`src/render/difficulty.ts`, `src/render/high-scores.ts`) and
 * the touch zones (`src/touch.ts`), so a button is tapped where it is drawn. Every button lies
 * above `TOUCH.flipperZoneY` (690) and left of the plunger lane.
 */
import { TABLE } from './config';

/** The three buttons of a row (picker or tabs) are centred on the playfield, Easy left. */
export const BUTTON_STEP = 134;
export const buttonX = (index: number): number => TABLE.centerX + (index - 1) * BUTTON_STEP;

export const CARD_LAYOUT = {
  /** The difficulty picker's buttons. */
  pick: { w: 124, h: 46 },
  /** The high-score tabs. */
  tab: { w: 116, h: 32 },
  /** The start card; it covers the launch hint at y 690, which does not apply while it is up. */
  title: { top: 240, h: 470, pickY: 450 },
  /** The end card while initials are typed: the entry (`ENTRY_LAYOUT`) on top, tabs under OK, then the table. */
  entering: { top: 40, h: 790, tabY: 423, headerY: 464 },
  /** The end card after saving, or when the score did not make the table: tabs, table, picker. */
  shown: { top: 60, h: 630, tabY: 212, headerY: 250, pickLabelY: 564, pickY: 604 },
  /** Rows of the table, below the header. */
  rows: { first: 28, step: 29 },
} as const;

/** The card views that have buttons: the start card, the entry, the finished end card. */
export type CardView = 'title' | 'entering' | 'shown';

/** A tap within a button, with a little slack (the buttons are 10 px apart). */
export function inButton(x: number, y: number, index: number, cy: number, size: { w: number; h: number }): boolean {
  return Math.abs(x - buttonX(index)) <= size.w / 2 + 4 && Math.abs(y - cy) <= size.h / 2 + 4;
}
