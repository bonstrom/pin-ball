/**
 * The win card's count-up (issue 3c): "YOU WIN!" with the three lines of the win bonus ticking up
 * into a running total. It is drawn before the score board's card (the board waits for it, see
 * `src/win-count.ts`). It reuses issue 1d's `drawCountUpCard`, scaled up so the rows are readable
 * on a phone. Colours come from the theme.
 */
import { TABLE } from '../config';
import { winCount, type WinCountView } from '../win-count';
import { rgba } from '../theme';
import { drawSymbol } from '../symbols';
import type { Drawing, DrawFrame, Rect } from './hooks';
import { drawCountUpCard, type CountUpRow } from './scoring-extras';

const fmt = (n: number) => n.toLocaleString('en-US');

/** The card before scaling: 3 rows and the total. */
const BASE: Rect = { x: 0, y: 0, w: 330, h: 142 };
const SCALE = 1.4;
const CENTER_Y = 380;

/** The table position of the card's centre, for tests and the screenshots. */
export const WIN_CARD = { cx: TABLE.centerX, cy: CENTER_Y, w: BASE.w * SCALE, h: BASE.h * SCALE } as const;

function drawWinCount(c: CanvasRenderingContext2D, f: DrawFrame, view: WinCountView): void {
  const { world, theme, kit, now } = f;
  const done = winCount.phase === 'done';
  // Cover the table and the cards behind (the core's win card, the board's, which waits).
  const back = c.createLinearGradient(0, 0, 0, TABLE.height);
  back.addColorStop(0, theme.bgTop);
  back.addColorStop(1, theme.bgBottom);
  c.fillStyle = back;
  c.fillRect(0, 0, TABLE.width, TABLE.height);

  const rows: CountUpRow[] = view.rows.map((r) => [r.label, '', r.points === null ? '' : fmt(r.points)]);
  c.save();
  c.translate(WIN_CARD.cx - (BASE.w * SCALE) / 2, WIN_CARD.cy - (BASE.h * SCALE) / 2);
  c.scale(SCALE, SCALE);
  drawCountUpCard(c, f, BASE, 'WIN BONUS', rows, `+${fmt(view.shown)}`, Math.min(1, winCount.elapsed / 200));
  c.restore();

  // The headline above the card, with a star either side.
  const top = WIN_CARD.cy - WIN_CARD.h / 2;
  c.fillStyle = theme.text;
  kit.text(c, 'YOU WIN!', TABLE.centerX, top - 70, 44, 'center', '900', 5);
  drawSymbol(c, 'star', TABLE.centerX - 170, top - 70, 30, Math.sin(now / 300) * 0.1);
  drawSymbol(c, 'star', TABLE.centerX + 170, top - 70, 30, -Math.sin(now / 300) * 0.1);
  c.fillStyle = rgba(theme.text, 0.8);
  kit.text(c, 'Final star! Every ball you hold back pays.', TABLE.centerX, top - 28, 15, 'center', '700', 4);

  // Under the card: the final score once counted, and what a press does.
  const bottom = WIN_CARD.cy + WIN_CARD.h / 2;
  if (done) {
    c.fillStyle = theme.text;
    kit.text(c, `Total score ${fmt(world.game.score)}`, TABLE.centerX, bottom + 40, 24, 'center', '900', 5);
  }
  c.globalAlpha = 0.65 + 0.35 * Math.sin(now / 250);
  c.fillStyle = theme.text;
  const touching = f.touch?.enabled === true;
  const verb = done ? 'continue' : 'skip';
  kit.text(c, touching ? `Tap to ${verb}` : `Press Enter to ${verb}`, TABLE.centerX, bottom + (done ? 82 : 50), 16, 'center', '700', 4);
  c.globalAlpha = 1;
}

export const winBonusDrawing: Drawing = {
  cards: (c, f) => {
    const view = winCount.view(f.world.game);
    if (view) drawWinCount(c, f, view);
  },
};
