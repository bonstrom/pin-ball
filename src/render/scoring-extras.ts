/**
 * Drawing for the scoring extras (issue 1d): the pulsing skill-shot lane, the "SKILL SHOT!" and
 * "COMBO ×N" banners and the ball bonus count-up card in the popup slot, and the door's
 * "BALL BONUS +N" banner. State comes from `scoringExtras(world)` (`src/scoring-extras.ts`).
 *
 * `drawCountUpCard` is exported so issue 3c can draw its win bonus lines with the same look.
 */
import { countUp } from '../bonus';
import { comboTimeLeft } from '../combo';
import { TABLE } from '../config';
import { multiballState } from '../multiball';
import { scoringExtras, type Banner } from '../scoring-extras';
import { rgba } from '../theme';
import { POPUP_SLOT, type Drawing, type DrawFrame, type Rect } from './hooks';
import { afterMultiballBanner } from './multiball';

/** One row of a count-up card: label (left), detail (middle), points (right). */
export type CountUpRow = [label: string, detail: string, points: string];

const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * A count-up card in `rect` (normally `POPUP_SLOT`): a title, up to four rows and the running
 * total at the bottom. `alpha` fades the whole card.
 */
export function drawCountUpCard(
  c: CanvasRenderingContext2D,
  frame: DrawFrame,
  rect: Rect,
  title: string,
  rows: CountUpRow[],
  total: string,
  alpha = 1,
): void {
  const { kit, theme } = frame;
  const { x, y, w, h } = rect;
  const cx = x + w / 2;
  c.globalAlpha = alpha;
  kit.glow(c, theme.accent, 16, 0.5);
  c.fillStyle = rgba(theme.hud, 0.95);
  c.beginPath();
  c.roundRect(x, y, w, h, 18);
  c.fill();
  kit.noGlow(c);
  c.strokeStyle = theme.accent;
  c.lineWidth = 3;
  c.stroke();

  c.fillStyle = theme.text;
  kit.text(c, title, cx, y + 22, 20, 'center', '900');
  const rowY = (i: number) => y + 47 + i * 17;
  rows.slice(0, 4).forEach(([label, detail, points], i) => {
    c.fillStyle = rgba(theme.text, 0.8);
    kit.text(c, label, x + 24, rowY(i), 13, 'left', '700');
    kit.text(c, detail, cx + 10, rowY(i), 13, 'center', '700');
    kit.text(c, points, x + w - 24, rowY(i), 13, 'right', '800');
  });
  c.strokeStyle = rgba(theme.outline, 0.25);
  c.lineWidth = 1;
  kit.line(c, { x: x + 20, y: y + h - 36 }, { x: x + w - 20, y: y + h - 36 }, 1);
  c.fillStyle = theme.accent;
  kit.text(c, total, cx, y + h - 18, 26, 'center', '900', 4);
  c.globalAlpha = 1;
}

/** The lit lane: a pulsing ring around its rollover while the skill shot is open. */
function drawLitLane(c: CanvasRenderingContext2D, frame: DrawFrame): void {
  const { world, kit, theme, now } = frame;
  const lane = scoringExtras(world).skill.lane;
  const r = lane === null ? undefined : world.table.rollovers[lane];
  if (!r) return;
  const pulse = 0.5 + 0.5 * Math.sin(now / 160);
  kit.glow(c, theme.accent, 8 + 10 * pulse, 0.9);
  c.lineWidth = 2.5;
  kit.circle(c, r.x, r.y, 13 + 3 * pulse, false);
  kit.noGlow(c);
  c.fillStyle = rgba(theme.accent, 0.18 + 0.22 * pulse);
  kit.circle(c, r.x, r.y, 12);
}

/** A banner pill centred at (x, y), shown from `at`: pops in, fades out over its last 300 ms. */
function drawBanner(c: CanvasRenderingContext2D, frame: DrawFrame, banner: Banner, x: number, y: number, size: number, at = banner.at): number {
  const { world, kit, theme } = frame;
  const age = world.time - at;
  const alpha = Math.min(1, age / 120, (banner.ms - age) / 300);
  if (alpha <= 0) return 0;
  const pop = 1 + 0.25 * Math.max(0, 1 - age / 200);
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.scale(pop, pop);
  // Roughly the text width of the rounded font at this size (no measureText: it is per frame).
  const w = Math.min(POPUP_SLOT.w, size * 0.62 * banner.text.length + 36);
  kit.glow(c, theme.accent, 14, 0.6);
  c.fillStyle = rgba(theme.hud, 0.95);
  c.beginPath();
  c.roundRect(-w / 2, -size * 0.85, w, size * 1.7, size * 0.85);
  c.fill();
  kit.noGlow(c);
  c.strokeStyle = theme.accent;
  c.lineWidth = 2.5;
  c.stroke();
  c.fillStyle = theme.text;
  kit.text(c, banner.text, 0, 1, size, 'center', '900');
  c.restore();
  return alpha;
}

/** Skill shot and combo banners, and the drain count-up card, in the popup slot. */
function drawPopups(c: CanvasRenderingContext2D, frame: DrawFrame): void {
  const { world } = frame;
  const s = scoringExtras(world);
  const count = s.count;
  if (count) {
    const elapsed = world.time - count.at;
    const { shown } = countUp(count.total, elapsed);
    const rows: CountUpRow[] = count.lines.map((l) => [l.label, l.detail, fmt(l.points)]);
    if (count.multiplier !== 1) rows.push(['Multiplier', `× ${count.multiplier}`, '']);
    drawCountUpCard(c, frame, POPUP_SLOT, count.title, rows, `+${fmt(shown)}`, Math.min(1, elapsed / 150));
    return;
  }
  const banner = s.banner;
  if (!banner || banner.kind === 'ballBonus') return;
  // One banner at a time: it waits while the multiball banner fills the slot.
  const at = afterMultiballBanner(banner.at, banner.ms, multiballState(world).startedAt);
  const age = world.time - at;
  if (age < 0 || age > banner.ms) return;
  const x = TABLE.centerX;
  const y = POPUP_SLOT.y + 40;
  if (banner.kind === 'combo') {
    // Gone as soon as the chain is (window over, or the ball was lost).
    const left = comboTimeLeft(s.chain, world.time);
    if (left <= 0) return;
    const alpha = drawBanner(c, frame, banner, x, y, 24, at);
    c.globalAlpha = alpha;
    frame.kit.bar(c, x - 55, y + 28, 110, 7, left, [frame.theme.accent, frame.theme.magic]);
    c.globalAlpha = 1;
  } else {
    drawBanner(c, frame, banner, x, y, 26, at);
  }
}

/** "BALL BONUS +N" after a door: over the level card, just below it, so the card does not hide it. */
function drawDoorBonus(c: CanvasRenderingContext2D, frame: DrawFrame): void {
  const { world } = frame;
  const banner = scoringExtras(world).banner;
  if (!banner || banner.kind !== 'ballBonus' || !world.transition || world.game.status === 'paused') return;
  const age = world.time - banner.at;
  if (age < 0 || age > banner.ms) return;
  drawBanner(c, frame, banner, TABLE.centerX, POPUP_SLOT.y + POPUP_SLOT.h + 25, 20);
}

export const scoringExtrasDrawing: Drawing = { underBall: drawLitLane, overBall: drawPopups, cards: drawDoorBonus };
