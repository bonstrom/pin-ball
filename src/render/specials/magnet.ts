/**
 * Nova's star magnet (issue 3b, rules in `src/specials/magnet.ts`): the field and the orbit as
 * faint dashed rings in the cached backdrop, the star (one sprite) turning slowly in the middle,
 * and while a ball is in orbit a glow behind the star and a lit orbit ring. Each pass gets a burst
 * and a points popup.
 */
import { SPECIAL } from '../../config';
import { magnetOf } from '../../specials/magnet';
import { starPath } from '../../symbols';
import { mix, rgba, type Theme } from '../../theme';
import type { DrawFrame, Drawing } from '../hooks';
import { TAU, WHITE } from '../kit';
import { firstSight, haloSprite, plusPoints, sprite, stamp, type Sprite } from './sprites';

function star(theme: Theme): Sprite {
  return sprite(theme, 'magnet-star', 40, 40, (c) => {
    const g = c.createRadialGradient(-3, -4, 1, 0, 0, 17);
    g.addColorStop(0, mix(theme.magic, WHITE, 0.6));
    g.addColorStop(0.6, theme.magic);
    g.addColorStop(1, theme.accent);
    c.fillStyle = g;
    starPath(c, 16, 5, 0.48);
    c.fill();
    c.strokeStyle = rgba(theme.outline, 0.7);
    c.lineWidth = 1.3;
    c.lineJoin = 'round';
    c.stroke();
    c.fillStyle = rgba(WHITE, 0.85);
    c.beginPath();
    c.ellipse(-3.5, -5, 1.8, 3.5, 0.6, 0, TAU);
    c.fill();
  });
}

/** The magnet's field and orbit (static, into the cached backdrop). */
function drawField(c: CanvasRenderingContext2D, { world, theme }: DrawFrame): void {
  const state = magnetOf(world);
  if (!state) return;
  const { at, r, orbit } = state.spec;
  c.fillStyle = rgba(theme.magic, 0.08);
  c.beginPath();
  c.arc(at.x, at.y, r, 0, TAU);
  c.fill();
  c.setLineDash([3, 7]);
  c.lineCap = 'round';
  c.strokeStyle = rgba(theme.outline, 0.22);
  c.lineWidth = 1.5;
  c.stroke();
  c.setLineDash([2, 5]);
  c.strokeStyle = rgba(theme.accent, 0.3);
  c.beginPath();
  c.arc(at.x, at.y, orbit, 0, TAU);
  c.stroke();
  c.setLineDash([]);
}

function draw(c: CanvasRenderingContext2D, { world, theme, kit, now }: DrawFrame): void {
  const state = magnetOf(world);
  if (!state) return;
  const { at, orbit } = state.spec;
  const pass = state.pass;
  if (firstSight(pass)) {
    const { x, y } = pass.ball.body.position;
    kit.burst(x, y, theme.magic, 10, 0.25);
    kit.popup(at.x, at.y - orbit - 22, plusPoints(world, SPECIAL.magnet), mix(theme.accent, theme.text, 0.6));
  }
  // The glow: on while a ball orbits, fading over 400 ms after.
  const glow = pass ? 1 : state.lastEnd !== null ? Math.max(0, 1 - (world.time - state.lastEnd) / 400) : 0;
  if (glow > 0) {
    c.globalAlpha = glow;
    stamp(c, haloSprite(theme, theme.magic, 46, 0.75), at.x, at.y, 0.9 + 0.1 * Math.sin(now / 90));
    c.strokeStyle = rgba(theme.accent, 0.6);
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(at.x, at.y, orbit + 4, 0, TAU);
    c.stroke();
    c.globalAlpha = 1;
  }
  c.save();
  c.translate(at.x, at.y);
  c.rotate((now / 2400) * (pass ? 4 : 1));
  stamp(c, star(theme), 0, 0, 1 + 0.12 * glow);
  c.restore();
}

export const magnetDrawing: Drawing = { backdrop: drawField, underBall: draw };
