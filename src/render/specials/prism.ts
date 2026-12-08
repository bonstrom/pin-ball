/**
 * Crystal's prism (issue 3b, rules in `src/specials/prism.ts`): a gem sprite on the table that
 * glows while lit, with a fan of rainbow beams, a ring counting down its time and rainbow glints
 * twinkling over the table; dim, with a ring filling up again, while it rests. The HUD shows a
 * "×2" pill with the seconds left (`PRISM_PILL`, under the multiball badge, right of BEST).
 */
import { seeded } from '../../specials/common';
import { PRISM, prismLeftMs, prismOf } from '../../specials/prism';
import { mix, rgba, type Theme } from '../../theme';
import type { DrawFrame, Drawing, Rect } from '../hooks';
import { TAU, WHITE } from '../kit';
import { firstSight, haloSprite, sprite, stamp, type Sprite } from './sprites';

/** The HUD pill while the prism is lit (HUD coordinates): under the score badge, right of BEST. */
/** The gem is drawn this much larger than its sprite. */
const GEM = 1.25;

export const PRISM_PILL: Rect = { x: 122, y: 54, w: 74, h: 13 };

/** Where the rainbow glints twinkle while it is lit: fixed spots over the open table. */
const GLINTS = (() => {
  const rnd = seeded(77);
  return Array.from({ length: 12 }, (_, i) => ({ x: 70 + rnd() * 430, y: 110 + rnd() * 500, phase: i * 1.7, size: 1.2 + rnd() * 0.9 }));
})();

/** The rainbow: the pony's own colours, light to deep. */
const rainbow = (theme: Theme) => [theme.accent, theme.magic, theme.walls[0]!, theme.walls[theme.walls.length - 1]!, mix(theme.accent, theme.walls[0]!, 0.5)];

function gem(theme: Theme): Sprite {
  return sprite(theme, 'prism', 44, 40, (c) => {
    const top = { x: 0, y: -16 };
    const left = { x: -18, y: 14 };
    const right = { x: 18, y: 14 };
    const mid = { x: 0, y: 6 };
    const face = (a: { x: number; y: number }, b: { x: number; y: number }, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(mid.x, mid.y);
      c.closePath();
      c.fill();
    };
    face(top, left, mix(theme.accent, WHITE, 0.55));
    face(top, right, mix(theme.walls[0]!, WHITE, 0.35));
    face(left, right, mix(theme.walls[0]!, theme.accent, 0.5));
    c.strokeStyle = rgba(theme.outline, 0.75);
    c.lineWidth = 1.4;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(top.x, top.y);
    c.lineTo(left.x, left.y);
    c.lineTo(right.x, right.y);
    c.closePath();
    c.stroke();
    c.strokeStyle = rgba(WHITE, 0.85);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(top.x, top.y + 2);
    c.lineTo(mid.x, mid.y);
    c.moveTo(left.x + 3, left.y - 1);
    c.lineTo(mid.x, mid.y);
    c.lineTo(right.x - 3, right.y - 1);
    c.stroke();
    c.fillStyle = rgba(WHITE, 0.9);
    c.beginPath();
    c.ellipse(-5, -4, 1.6, 4, 0.5, 0, TAU);
    c.fill();
  });
}

function glint(theme: Theme, color: string): Sprite {
  return sprite(theme, `prism-glint:${color}`, 16, 16, (c) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 1.6 : 7;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.fillStyle = rgba(WHITE, 0.9);
    c.beginPath();
    c.arc(0, 0, 1.4, 0, TAU);
    c.fill();
  });
}

function draw(c: CanvasRenderingContext2D, { world, theme, kit, now }: DrawFrame): void {
  const state = prismOf(world);
  if (!state) return;
  const { x, y } = state.spec.at;
  const colors = rainbow(theme);
  if (firstSight(state.lit)) {
    kit.burst(x, y, theme.accent, 14, 0.3);
    kit.burst(x, y, theme.walls[0]!, 10, 0.3);
    kit.popup(x, y - 30, '×2 POINTS', mix(theme.accent, theme.text, 0.6), 18, 1400);
  }

  if (state.phase === 'lit') {
    const left = (state.until - world.time) / PRISM.litMs;
    // Rainbow glints over the table.
    GLINTS.forEach((g, i) => {
      const a = Math.sin(now / 320 + g.phase);
      if (a <= 0.15) return;
      c.globalAlpha = Math.min(1, a * 1.2);
      stamp(c, glint(theme, colors[i % colors.length]!), g.x, g.y, g.size * (0.6 + 0.4 * a));
    });
    c.globalAlpha = 1;
    // A fan of beams out of the prism, down and to the right.
    c.lineCap = 'round';
    c.lineWidth = 3.5;
    colors.forEach((color, i) => {
      const a = 0.35 + i * 0.16 + 0.04 * Math.sin(now / 400 + i);
      c.strokeStyle = rgba(color, 0.4);
      c.beginPath();
      c.moveTo(x + 8, y + 6);
      c.lineTo(x + 8 + Math.cos(a) * 62, y + 6 + Math.sin(a) * 62);
      c.stroke();
    });
    const pulse = 0.85 + 0.15 * Math.sin(now / 160);
    stamp(c, haloSprite(theme, theme.magic, 34, 0.8), x, y, pulse);
    // The time left, as a ring that empties.
    c.strokeStyle = rgba(theme.accent, 0.85);
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(x, y + 2, 31, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    c.stroke();
    stamp(c, gem(theme), x, y, GEM * 1.05);
    return;
  }
  if (state.phase === 'resting') {
    // Dim while it rests; a faint ring fills up until it can be lit again.
    const back = 1 - (state.until - world.time) / PRISM.cooldownMs;
    c.strokeStyle = rgba(theme.outline, 0.25);
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y + 2, 31, -Math.PI / 2, -Math.PI / 2 + TAU * back);
    c.stroke();
    c.globalAlpha = 0.5;
    stamp(c, gem(theme), x, y, GEM);
    c.globalAlpha = 1;
    return;
  }
  // Ready: a slow sparkle invites a shot.
  stamp(c, haloSprite(theme, theme.magic, 26, 0.45), x, y, 0.9 + 0.1 * Math.sin(now / 500));
  stamp(c, gem(theme), x, y, GEM);
  const s = Math.sin(now / 450);
  if (s > 0) {
    c.globalAlpha = s;
    stamp(c, glint(theme, WHITE), x + 9, y - 9, 0.6 + 0.3 * s);
    c.globalAlpha = 1;
  }
}

/** The "×2" pill in the HUD with the seconds of double points left. */
function drawHud(c: CanvasRenderingContext2D, { world, theme, kit }: DrawFrame): void {
  const ms = prismLeftMs(world);
  if (ms <= 0) return;
  const { x, y, w, h } = PRISM_PILL;
  c.fillStyle = theme.accent;
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.fill();
  // The part of the pill still to run is brighter.
  c.fillStyle = rgba(WHITE, 0.3);
  c.beginPath();
  c.roundRect(x, y, Math.max(h, w * (ms / PRISM.litMs)), h, h / 2);
  c.fill();
  c.fillStyle = WHITE;
  kit.text(c, `PRISM ×2  ${Math.ceil(ms / 1000)}s`, x + w / 2, y + h / 2 + 0.5, 9, 'center', '800');
}

export const prismDrawing: Drawing = { underBall: draw, hud: drawHud };
