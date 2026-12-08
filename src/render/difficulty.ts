/**
 * Issue 2b: the start card with the difficulty picker, the picker on the finished game-over and
 * win cards (cards hook), and the difficulty tag in the HUD's `difficulty` slot (hud hook).
 * Button places come from `CARD_LAYOUT` (shared with the touch zones in `src/touch.ts`).
 */
import { buttonX, CARD_LAYOUT } from '../card-layout';
import { TABLE } from '../config';
import { DIFFICULTIES, infoOf, type Difficulty } from '../difficulty';
import { shownInitials } from '../high-scores';
import { LEVELS, targetFor } from '../levels';
import { board } from '../score-board';
import { drawSymbol } from '../symbols';
import { mix, rgba } from '../theme';
import { HUD_SLOTS, type Drawing, type DrawFrame, type DrawHook } from './hooks';

/** Text on an accent-filled button or dot: the same in both modes. */
const WHITE = '#ffffff'; // mode-independent

/**
 * Three rounded buttons, Easy / Normal / Hard, centred on `y`: the selected one filled with the
 * level palette's accent. The picker and the high-score tabs share this look.
 */
export function drawButtonRow(c: CanvasRenderingContext2D, f: DrawFrame, y: number, size: { w: number; h: number }, selected: Difficulty, fontSize: number): void {
  const { kit, theme } = f;
  DIFFICULTIES.forEach(({ id, label }, i) => {
    const x = buttonX(i) - size.w / 2;
    const on = id === selected;
    c.beginPath();
    c.roundRect(x, y - size.h / 2, size.w, size.h, size.h / 2);
    if (on) {
      kit.glow(c, theme.accent, 12, 0.5);
      c.fillStyle = theme.accent;
      c.fill();
      kit.noGlow(c);
    } else {
      c.fillStyle = rgba(theme.text, 0.06);
      c.fill();
      c.strokeStyle = rgba(theme.text, 0.3);
      c.lineWidth = 2;
      c.stroke();
    }
    c.fillStyle = on ? WHITE : rgba(theme.text, 0.8);
    kit.text(c, label, buttonX(i), y + 1, fontSize, 'center', on ? '900' : '800', 0);
  });
}

/** The card (white by day, deep by night) with the pony-coloured border (the look of the end cards). */
function drawCardBox(c: CanvasRenderingContext2D, f: DrawFrame, top: number, height: number): void {
  const { kit, theme } = f;
  const x = TABLE.centerX - 240;
  const w = 480;
  kit.glow(c, theme.accent, 24, 0.6);
  c.fillStyle = theme.card;
  c.beginPath();
  c.roundRect(x, top, w, height, 22);
  c.fill();
  kit.noGlow(c);
  const border = c.createLinearGradient(x, 0, x + w, 0);
  theme.walls.forEach((wall, i) => border.addColorStop(i / Math.max(1, theme.walls.length - 1), wall));
  c.strokeStyle = border;
  c.lineWidth = 5;
  c.stroke();
}

/** The start card: the title, the picker, what the choice means, and how to start. */
function drawStartCard(c: CanvasRenderingContext2D, f: DrawFrame): void {
  const { kit, theme, now } = f;
  const { top, h, pickY } = CARD_LAYOUT.title;
  const cx = TABLE.centerX;
  const choice = board.choice;
  const text = (value: string, y: number, size: number, color: string, weight = '800') => {
    c.fillStyle = color;
    kit.text(c, value, cx, y, size, 'center', weight, 0);
  };
  // The table waits, dimmed, behind the card.
  c.fillStyle = rgba(theme.outline, 0.35);
  c.fillRect(0, 0, TABLE.width, TABLE.height);
  drawCardBox(c, f, top, h);

  text('Pony Pinball', top + 62, 42, theme.text, '900');
  // The six ponies' symbols, in level order.
  LEVELS.forEach((level, i) => {
    c.fillStyle = level.palette.accent;
    drawSymbol(c, level.symbol, cx + (i - 2.5) * 40, top + 118, 12, Math.sin(now / 400 + i) * 0.15);
  });
  text('Pick a difficulty', top + 168, 16, rgba(theme.text, 0.75));
  drawButtonRow(c, f, pickY, CARD_LAYOUT.pick, choice, 19);

  // What the choice means: the first door and the star, and the best score on it.
  const first = targetFor(LEVELS[0]!, choice).toLocaleString('en-US');
  const star = targetFor(LEVELS[LEVELS.length - 1]!, choice).toLocaleString('en-US');
  text(`First door at ${first} points  ·  the star at ${star}`, pickY + 58, 14, theme.text, '700');
  const best = board.tables[choice][0];
  const label = infoOf(choice).label;
  text(best ? `Best on ${label}: ${best.score.toLocaleString('en-US')}  ${shownInitials(best).trim()}` : `No scores yet on ${label}`, pickY + 86, 14, rgba(theme.text, 0.75), '700');

  const touching = f.touch?.enabled;
  text(touching ? 'Tap a difficulty to choose it' : 'Choose with ← → or 1 2 3, or click one', top + h - 86, 14, rgba(theme.text, 0.6), '700');
  text(touching ? 'Tap to start' : 'Press Enter or click to start', top + h - 44, 20, mix(theme.text, theme.card, 0.25 + 0.25 * Math.sin(now / 300)), '900');
}

/** The picker on a finished end card: the difficulty of the next game. */
function drawEndPicker(c: CanvasRenderingContext2D, f: DrawFrame): void {
  const { kit, theme } = f;
  const { pickLabelY, pickY } = CARD_LAYOUT.shown;
  c.fillStyle = rgba(theme.text, 0.6);
  kit.text(c, f.touch?.enabled ? 'NEXT GAME' : 'NEXT GAME  ·  ← → or 1 2 3', TABLE.centerX, pickLabelY, 11, 'center', '800', 0);
  drawButtonRow(c, f, pickY, CARD_LAYOUT.pick, board.choice, 17);
}

const drawCards: DrawHook = (c, f) => {
  const { status } = f.world.game;
  if (board.phase === 'title') drawStartCard(c, f);
  else if ((status === 'gameOver' || status === 'won') && (board.phase === 'saved' || board.phase === 'shown')) drawEndPicker(c, f);
};

/** The HUD tag: the difficulty's letter in an accent dot, then its name. */
const drawTag: DrawHook = (c, { world, kit, theme }) => {
  const { x, y, w, h } = HUD_SLOTS.difficulty;
  const { tag, label } = infoOf(world.game.difficulty);
  c.fillStyle = rgba(theme.accent, 0.14);
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.fill();
  c.fillStyle = theme.accent;
  kit.circle(c, x + h / 2, y + h / 2, h / 2);
  c.fillStyle = WHITE;
  kit.text(c, tag, x + h / 2, y + h / 2 + 0.5, 10, 'center', '900', 0);
  c.fillStyle = rgba(theme.text, 0.8);
  kit.text(c, label.toUpperCase(), x + h + 3, y + h / 2 + 0.5, 9, 'left', '800', 0);
};

export const difficultyDrawing: Drawing = { cards: drawCards, hud: drawTag };
