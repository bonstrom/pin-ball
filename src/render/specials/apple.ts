/**
 * Cider's falling apple (issue 3b, rules in `src/specials/apple.ts`): a row of small pips under
 * the tree fills with each tree hit (8 drop an apple), and the apple is one stamped sprite that
 * sways as it falls, with its shadow on the table; a missed apple fades at the bottom, a caught
 * one bursts with a points popup.
 */
import { SPECIAL } from '../../config';
import { appleOf, APPLE } from '../../specials/apple';
import { mix, rgba, type Theme } from '../../theme';
import type { DrawFrame, Drawing } from '../hooks';
import { WHITE } from '../kit';
import { firstSight, plusPoints, sprite, stamp, type Sprite } from './sprites';

/** Where the hit pips sit: in the gap under the tree, left of the lowest tree bumper. */
const PIPS = { x: 146, y: 302, gap: 7.5, r: 2.8 };

function appleSprite(theme: Theme): Sprite {
  const red = theme.accent;
  return sprite(theme, 'apple', 26, 30, (c) => {
    // Stem and leaf.
    c.strokeStyle = mix(theme.outline, theme.walls[1]!, 0.2);
    c.lineWidth = 1.8;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, -6);
    c.quadraticCurveTo(0.5, -10, 2.5, -12.5);
    c.stroke();
    c.fillStyle = mix(theme.walls[1]!, theme.outline, 0.3);
    c.beginPath();
    c.ellipse(6, -11, 5, 2.4, -0.5, 0, Math.PI * 2);
    c.fill();
    // Two round halves.
    const g = c.createRadialGradient(-3, -3, 1, 0, 1, 12);
    g.addColorStop(0, mix(red, WHITE, 0.45));
    g.addColorStop(0.6, red);
    g.addColorStop(1, mix(red, theme.outline, 0.35));
    c.fillStyle = g;
    c.beginPath();
    c.arc(-4, 1.5, 8.2, 0, Math.PI * 2);
    c.arc(4, 1.5, 8.2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = rgba(theme.outline, 0.55);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, -5.5);
    c.quadraticCurveTo(-2, -1, 0, 1);
    c.stroke();
    c.fillStyle = rgba(WHITE, 0.8);
    c.beginPath();
    c.ellipse(-5, -2.5, 2.4, 1.4, -0.6, 0, Math.PI * 2);
    c.fill();
  });
}

function shadowSprite(theme: Theme): Sprite {
  return sprite(theme, 'apple-shadow', 26, 10, (c) => {
    c.fillStyle = rgba(theme.outline, 0.18);
    c.beginPath();
    c.ellipse(0, 0, 11, 3.8, 0, 0, Math.PI * 2);
    c.fill();
  });
}

function pipSprite(theme: Theme, full: boolean): Sprite {
  return sprite(theme, `apple-pip:${full}`, 7, 7, (c) => {
    c.fillStyle = full ? theme.accent : rgba(theme.outline, 0.12);
    c.strokeStyle = rgba(theme.outline, full ? 0.6 : 0.3);
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(0, 0, PIPS.r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  });
}

function draw(c: CanvasRenderingContext2D, { world, theme, kit }: DrawFrame): void {
  const state = appleOf(world);
  if (!state) return;
  if (firstSight(state.caught)) {
    const { x, y } = state.caught;
    kit.burst(x, y, theme.accent, 16, 0.3);
    kit.burst(x, y, theme.walls[1]!, 8, 0.25);
    kit.popup(x, y - 22, plusPoints(world, SPECIAL.apple), mix(theme.accent, theme.text, 0.6), 20);
  }
  // The tree's pips: one per hit towards the next apple (all lit while one falls).
  const lit = state.apple ? state.spec.everyHits : state.hits;
  for (let i = 0; i < state.spec.everyHits; i++) stamp(c, pipSprite(theme, i < lit), PIPS.x + i * PIPS.gap, PIPS.y);

  const apple = state.apple;
  if (!apple) return;
  const fade = apple.fadingAt === null ? 1 : Math.max(0, 1 - (world.time - apple.fadingAt) / APPLE.fadeMs);
  const sway = Math.sin(world.time / 260) * 0.25;
  c.globalAlpha = fade;
  stamp(c, shadowSprite(theme), apple.x + 7, apple.y + 14, 1.2);
  c.save();
  c.translate(apple.x, apple.y);
  c.rotate(sway);
  stamp(c, appleSprite(theme), 0, 0, 1.2);
  c.restore();
  c.globalAlpha = 1;
}

export const appleDrawing: Drawing = { underBall: draw };
