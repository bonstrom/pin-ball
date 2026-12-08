/**
 * Confetti's balloon (issue 3b, rules in `src/specials/balloon.ts`): a peg in the backdrop where
 * the string is tied, the balloon (one stamped sprite) bobbing on its string, rising with the
 * held ball hanging under it, popping into confetti at the top, and a new one inflating at the
 * peg during the cooldown.
 */
import { SPECIAL } from '../../config';
import { BALLOON, balloonFill, balloonOf, type BalloonState } from '../../specials/balloon';
import { mix, rgba, type Theme } from '../../theme';
import type { World } from '../../world';
import type { DrawFrame, Drawing } from '../hooks';
import { WHITE } from '../kit';
import { firstSight, plusPoints, sprite, stamp, type Sprite } from './sprites';

/** The peg sits this far below the balloon's resting centre. */
const STRING = 30;

function balloonSprite(theme: Theme): Sprite {
  const color = theme.walls[0]!;
  return sprite(theme, 'balloon', 40, 48, (c) => {
    // The knot.
    c.fillStyle = mix(color, theme.outline, 0.25);
    c.beginPath();
    c.moveTo(0, 17);
    c.lineTo(-3.5, 22);
    c.lineTo(3.5, 22);
    c.closePath();
    c.fill();
    const g = c.createRadialGradient(-5, -7, 2, 0, -1, 20);
    g.addColorStop(0, mix(color, WHITE, 0.6));
    g.addColorStop(0.55, color);
    g.addColorStop(1, mix(color, theme.outline, 0.3));
    c.fillStyle = g;
    c.strokeStyle = rgba(theme.outline, 0.55);
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(0, -1, 16, 18.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = rgba(WHITE, 0.75);
    c.beginPath();
    c.ellipse(-6.5, -8, 3.2, 5.5, 0.5, 0, Math.PI * 2);
    c.fill();
  });
}

/** The balloon's centre and size now. */
function balloonAt(world: World, state: BalloonState, now: number): { x: number; y: number; k: number } {
  const { at } = state.spec;
  if (state.phase === 'lifting') {
    // It rises off the ball over the first 200 ms, then carries it up.
    const rise = Math.min(1, (world.time - state.liftedAt) / 200);
    return { x: state.hold.x, y: state.hold.y - BALLOON.hang * rise, k: 1 };
  }
  const fill = balloonFill(world, state);
  const bob = state.phase === 'ready' ? 1 : 0;
  // A half-full balloon sits lower on its string.
  return {
    x: at.x + Math.sin(now / 800) * 1.5 * bob,
    y: at.y + Math.sin(now / 560) * 2 * bob + (1 - fill) * 12,
    k: 0.3 + 0.7 * fill,
  };
}

/** The tie peg (static, into the cached backdrop). */
function drawPeg(c: CanvasRenderingContext2D, { world, theme, kit }: DrawFrame): void {
  const state = balloonOf(world);
  if (!state) return;
  const { x, y } = state.spec.at;
  c.fillStyle = rgba(theme.outline, 0.15);
  kit.circle(c, x + 1.5, y + STRING + 2, 4.5);
  c.fillStyle = mix(theme.paddle, theme.outline, 0.3);
  kit.circle(c, x, y + STRING, 3.5);
  c.fillStyle = rgba(WHITE, 0.8);
  kit.circle(c, x - 1, y + STRING - 1, 1.2);
}

function draw(c: CanvasRenderingContext2D, { world, theme, kit, now }: DrawFrame): void {
  const state = balloonOf(world);
  if (!state) return;
  if (firstSight(state.caught)) {
    kit.popup(state.caught.x + 26, state.caught.y - 30, plusPoints(world, SPECIAL.balloon), mix(theme.accent, theme.text, 0.6));
  }
  if (firstSight(state.popped)) {
    const { x, y } = state.popped;
    kit.burst(x, y, theme.walls[0]!, 16, 0.35);
    kit.burst(x, y, theme.accent, 10, 0.3);
    kit.burst(x, y, theme.magic, 8, 0.25);
  }
  const b = balloonAt(world, state, now);
  const { at } = state.spec;
  // The string: to the peg, or to the ball it carries.
  const end = state.phase === 'lifting' ? { x: state.hold.x, y: state.hold.y - 10 } : { x: at.x, y: at.y + STRING };
  const top = b.y + 21 * b.k;
  if (end.y > top) {
    c.strokeStyle = rgba(theme.outline, 0.5);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(b.x, top);
    c.quadraticCurveTo(b.x + 4 * Math.sin(now / 300), (top + end.y) / 2, end.x, end.y);
    c.stroke();
  }
  c.globalAlpha = 0.45 + 0.55 * b.k;
  stamp(c, balloonSprite(theme), b.x, b.y, b.k);
  c.globalAlpha = 1;
}

export const balloonDrawing: Drawing = { backdrop: drawPeg, underBall: draw };
