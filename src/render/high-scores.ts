/**
 * The game-over and win cards with the top-10 tables (one tab per difficulty, issue 2b) and the
 * initials entry (cards hook). It draws a larger card over the core's small one, so the core card
 * is hidden behind it. The difficulty picker on it is drawn by `src/render/difficulty.ts`.
 */
import { CARD_LAYOUT } from '../card-layout';
import { TABLE } from '../config';
import { infoOf } from '../difficulty';
import { shownInitials, type Entry } from '../high-scores';
import { ENTRY_LAYOUT } from '../initials';
import { LEVELS } from '../levels';
import { board } from '../score-board';
import { drawSymbol } from '../symbols';
import { mix, rgba } from '../theme';
import { drawButtonRow } from './difficulty';
import type { Drawing, DrawFrame } from './hooks';

/** The celebration pink (new high score, the new row): the same in both modes. */
const PINK = '#e0408f'; // mode-independent
/** Text on the accent-filled OK button. */
const WHITE = '#ffffff'; // mode-independent

/** The card's width; its heights and the rows' places are in `CARD_LAYOUT` (shared with the touch zones). */
const CARD = { x: TABLE.centerX - 240, w: 480 } as const;

function drawCard(c: CanvasRenderingContext2D, f: DrawFrame): void {
  const { world, kit, theme, now } = f;
  const { game } = world;
  const entering = board.phase === 'entering';
  const { table, rank, tab } = board.view();
  const won = game.status === 'won';
  const newBest = game.score > game.bestBefore;
  // While entering: the entry block on top (at `ENTRY_LAYOUT`), then tabs and table. Afterwards a
  // shorter card: tabs, table and the difficulty picker (drawn by src/render/difficulty.ts).
  const L = entering ? CARD_LAYOUT.entering : CARD_LAYOUT.shown;
  const { top, h: height } = L;

  kit.glow(c, theme.accent, 24, 0.6);
  c.fillStyle = theme.card;
  c.beginPath();
  c.roundRect(CARD.x, top, CARD.w, height, 22);
  c.fill();
  kit.noGlow(c);
  const border = c.createLinearGradient(CARD.x, 0, CARD.x + CARD.w, 0);
  theme.walls.forEach((w, i) => border.addColorStop(i / Math.max(1, theme.walls.length - 1), w));
  c.strokeStyle = border;
  c.lineWidth = 5;
  c.stroke();

  const text = (value: string, x: number, y: number, size: number, color: string, weight = '800', align: CanvasTextAlign = 'center') => {
    c.fillStyle = color;
    kit.text(c, value, x, y, size, align, weight, 0);
  };
  const cx = TABLE.centerX;
  const dim = rgba(theme.text, 0.75);

  // Title and score.
  const titleY = top + 52;
  text(won ? 'Congratulations!' : 'Game Over', cx, titleY, 34, theme.text, '900');
  if (won) {
    drawSymbol(c, 'star', CARD.x + 44, titleY, 26, Math.sin(now / 300) * 0.1);
    drawSymbol(c, 'star', CARD.x + CARD.w - 44, titleY, 26, -Math.sin(now / 300) * 0.1);
  }
  const reached = LEVELS[game.level]?.pony ?? '';
  const played = infoOf(game.difficulty).label;
  text(`Score ${game.score.toLocaleString('en-US')}  ·  ${won ? 'all six levels' : `reached ${reached}`}  ·  ${played}`, cx, titleY + 36, 15, theme.text, '700');
  if (newBest) text(`★ New ${played} high score! ★`, cx, titleY + 62, 15, PINK);

  if (entering) drawEntry(c, f, top);

  // The tabs, one table per difficulty, and the table of the tab shown.
  drawButtonRow(c, f, L.tabY, CARD_LAYOUT.tab, tab, 15);
  drawTable(c, f, table, rank, L.headerY, L.headerY + CARD_LAYOUT.rows.first);

  // The way on.
  const touching = f.touch?.enabled;
  const prompt = entering
    ? touching
      ? 'Tap the arrows, then OK'
      : 'Type, use ↑ ↓ ← → or click  ·  Enter saves'
    : touching
      ? 'Tap here to play again'
      : 'Enter or click plays again  ·  Tab: other tables';
  const blink = mix(theme.text, theme.card, 0.25 + 0.25 * Math.sin(now / 300));
  text(prompt, cx, top + height - 28, 15, entering ? dim : blink, '700');
}

/** The three big letters with an arrow above and below each, and the OK button. */
function drawEntry(c: CanvasRenderingContext2D, f: DrawFrame, top: number): void {
  const { kit, theme, now } = f;
  const L = ENTRY_LAYOUT;
  const { letters, cursor } = board.initials;
  c.fillStyle = rgba(theme.text, 0.75);
  kit.text(c, 'Enter your initials', TABLE.centerX, top + 132, 14, 'center', '800', 0);
  const pulse = 0.5 + 0.5 * Math.sin(now / 250);
  for (let i = 0; i < letters.length; i++) {
    const x = L.columnX(i);
    const active = i === cursor;
    const w = L.columnHalfWidth * 2 - 8;
    // The letter's slot.
    c.fillStyle = active ? rgba(theme.accent, 0.18 + 0.12 * pulse) : rgba(theme.text, 0.06);
    c.beginPath();
    c.roundRect(x - w / 2, L.letterY - 34, w, 68, 14);
    c.fill();
    if (active) {
      c.strokeStyle = theme.accent;
      c.lineWidth = 3;
      c.stroke();
    }
    c.fillStyle = active ? theme.text : rgba(theme.text, 0.8);
    kit.text(c, letters[i] === ' ' ? '_' : letters[i]!, x, L.letterY + 2, 54, 'center', '900', 0);
    // Arrows.
    for (const dir of [-1, 1]) {
      const y = dir < 0 ? L.upY : L.downY;
      c.fillStyle = active ? theme.accent : rgba(theme.text, 0.45);
      c.beginPath();
      c.moveTo(x - 16, y - dir * 8);
      c.lineTo(x + 16, y - dir * 8);
      c.lineTo(x, y + dir * 10);
      c.closePath();
      c.fill();
    }
  }
  // OK.
  const { ok } = L;
  kit.glow(c, theme.accent, 12, 0.5);
  c.fillStyle = theme.accent;
  c.beginPath();
  c.roundRect(ok.x - ok.w / 2, ok.y - ok.h / 2, ok.w, ok.h, ok.h / 2);
  c.fill();
  kit.noGlow(c);
  c.fillStyle = WHITE;
  kit.text(c, 'OK', ok.x, ok.y + 1, 24, 'center', '900', 0);
}

function drawTable(c: CanvasRenderingContext2D, f: DrawFrame, table: readonly Entry[], rank: number, headerY: number, firstY: number): void {
  const { kit, theme, now } = f;
  const x = { rank: TABLE.centerX - 200, initials: TABLE.centerX - 150, score: TABLE.centerX + 30, pony: TABLE.centerX + 60 };
  const row = (y: number, cols: [string, string, string, string], color: string, size: number, weight: string) => {
    c.fillStyle = color;
    kit.text(c, cols[0], x.rank, y, size, 'right', weight, 0);
    kit.text(c, cols[1], x.initials, y, size, 'left', weight, 0);
    kit.text(c, cols[2], x.score, y, size, 'right', weight, 0);
    kit.text(c, cols[3], x.pony, y, size, 'left', weight, 0);
  };
  row(headerY, ['#', 'NAME', 'SCORE', 'PONY'], rgba(theme.text, 0.6), 12, '800');
  c.fillStyle = rgba(theme.text, 0.2);
  c.fillRect(x.rank - 30, headerY + 12, 420, 1.5);
  if (table.length === 0) {
    c.fillStyle = rgba(theme.text, 0.5);
    kit.text(c, 'No scores yet', TABLE.centerX, firstY + 4.5 * CARD_LAYOUT.rows.step, 18, 'center', '800', 0);
    return;
  }
  for (let i = 0; i < 10; i++) {
    const y = firstY + i * CARD_LAYOUT.rows.step;
    const e = table[i];
    if (i === rank) {
      c.fillStyle = rgba(PINK, 0.12 + 0.08 * Math.sin(now / 250));
      c.beginPath();
      c.roundRect(x.rank - 34, y - 13, 428, 26, 10);
      c.fill();
    }
    if (!e) {
      row(y, [String(i + 1), '---', '', ''], rgba(theme.text, 0.25), 16, '700');
      continue;
    }
    const pony = (LEVELS[e.level]?.pony ?? '') + (e.won ? ' ★' : '');
    row(y, [String(i + 1), shownInitials(e), e.score.toLocaleString('en-US'), pony], i === rank ? PINK : theme.text, 16, i === rank ? '900' : '700');
  }
}

export const highScoresDrawing: Drawing = {
  cards: (c, f) => {
    const { status } = f.world.game;
    if (status === 'gameOver' || status === 'won') drawCard(c, f);
  },
};
