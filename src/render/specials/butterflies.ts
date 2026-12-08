/**
 * Buttercup's butterflies (issue 3b, rules in `src/specials/butterflies.ts`): each one is two
 * stamped sprites, flapping wings (squeezed sideways) and a body, with a soft shadow on the
 * table. A catch bursts into sparkles with a points popup; a new one flutters in from the side.
 */
import { SPECIAL } from '../../config';
import { butterfliesOf, butterflyView } from '../../specials/butterflies';
import { mix, rgba, type Theme } from '../../theme';
import type { DrawFrame, Drawing } from '../hooks';
import { WHITE } from '../kit';
import { firstSight, plusPoints, sprite, stamp, type Sprite } from './sprites';

/** Drawn this much larger than the sprites' own size. */
const SIZE = 1.35;

/** The wing colours, one per butterfly, from the pony's palette. */
const wingColors = (theme: Theme) => [theme.walls[0]!, theme.accent, theme.walls[theme.walls.length - 1]!];

function wings(theme: Theme, color: string): Sprite {
  return sprite(theme, `butterfly-wings:${color}`, 34, 28, (c) => {
    for (const side of [-1, 1]) {
      const lobes: [number, number, number, number, number][] = [
        [side * 8, -4, 8.5, 6.5, side * -0.55],
        [side * 6, 5.5, 5.5, 4.5, side * 0.5],
      ];
      for (const [x, y, rx, ry, rot] of lobes) {
        const g = c.createLinearGradient(0, y - ry, 0, y + ry);
        g.addColorStop(0, mix(color, WHITE, 0.55));
        g.addColorStop(1, color);
        c.fillStyle = g;
        c.strokeStyle = rgba(theme.outline, 0.7);
        c.lineWidth = 1.1;
        c.beginPath();
        c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      // White spots on the upper wing, a dot on the lower.
      c.fillStyle = rgba(WHITE, 0.85);
      c.beginPath();
      c.arc(side * 10.5, -5.5, 2.2, 0, Math.PI * 2);
      c.arc(side * 6.5, 6, 1.4, 0, Math.PI * 2);
      c.fill();
    }
  });
}

function body(theme: Theme): Sprite {
  return sprite(theme, 'butterfly-body', 12, 26, (c) => {
    c.strokeStyle = rgba(theme.outline, 0.85);
    c.lineWidth = 1;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-0.8, -7);
    c.quadraticCurveTo(-3, -11, -4.5, -12);
    c.moveTo(0.8, -7);
    c.quadraticCurveTo(3, -11, 4.5, -12);
    c.stroke();
    c.fillStyle = theme.outline;
    c.beginPath();
    c.ellipse(0, 0, 2.1, 8, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = rgba(WHITE, 0.6);
    c.beginPath();
    c.ellipse(-0.6, -2.5, 0.7, 3, 0, 0, Math.PI * 2);
    c.fill();
  });
}

function shadow(theme: Theme): Sprite {
  return sprite(theme, 'butterfly-shadow', 30, 12, (c) => {
    c.fillStyle = rgba(theme.outline, 0.16);
    c.beginPath();
    c.ellipse(0, 0, 13, 4.5, 0, 0, Math.PI * 2);
    c.fill();
  });
}

function draw(c: CanvasRenderingContext2D, { world, theme, kit, now }: DrawFrame): void {
  const state = butterfliesOf(world);
  if (!state) return;
  const colors = wingColors(theme);
  for (const fly of state.flies) {
    if (firstSight(fly.caught)) {
      const { x, y } = fly.caught;
      kit.burst(x, y, colors[fly.index % colors.length]!, 14, 0.3);
      kit.burst(x, y, theme.magic, 8, 0.22);
      kit.popup(x, y - 20, plusPoints(world, SPECIAL.butterfly), mix(theme.accent, theme.text, 0.6));
    }
    const { at, k } = butterflyView(world, state, fly);
    if (k <= 0) continue;
    const flap = Math.sin(now / 55 + fly.index * 2.1);
    const tilt = 0.25 * Math.sin(now / 900 + fly.index);
    c.globalAlpha = k;
    // It flies a little above the table: its shadow falls down-right.
    stamp(c, shadow(theme), at.x + 8, at.y + 15, SIZE * (0.7 + 0.3 * Math.abs(flap)));
    c.save();
    c.translate(at.x, at.y - 2 * Math.abs(flap));
    c.rotate(tilt);
    c.save();
    c.scale(0.25 + 0.75 * Math.abs(flap), 1);
    stamp(c, wings(theme, colors[fly.index % colors.length]!), 0, 0, SIZE);
    c.restore();
    stamp(c, body(theme), 0, 0, SIZE);
    c.restore();
  }
  c.globalAlpha = 1;
}

export const butterfliesDrawing: Drawing = { underBall: draw };
