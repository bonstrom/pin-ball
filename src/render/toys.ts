/**
 * Drawing for the table toys of `src/toys.ts` (issue 1b): saucer dimples and the moving target's
 * groove in the cached backdrop; spinners, the saucer's glow and the moving targets every frame
 * under the balls. Registered in `src/render/index.ts`.
 */
import { POINTS } from '../config';
import { LEVELS } from '../levels';
import { scoreMultiplier } from '../scoring';
import { drawSymbol } from '../symbols';
import type { Table } from '../table';
import { mix, rgba } from '../theme';
import { holding, toysOf } from '../toys';
import type { World } from '../world';
import type { DrawFrame, Drawing } from './hooks';
import { TAU, WHITE } from './kit';

/** Static parts: the saucer holes and the moving target's groove. */
function drawBackdrop(c: CanvasRenderingContext2D, { world, theme, kit }: DrawFrame): void {
  const toys = toysOf(world);
  for (const m of toys.movers) {
    const { path, h } = m.spec;
    c.strokeStyle = rgba(theme.outline, 0.1);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.lineWidth = h * 0.55;
    c.beginPath();
    c.moveTo(path[0]!.x, path[0]!.y);
    for (const p of path.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
    c.strokeStyle = rgba(theme.highlight, 0.5);
    c.lineWidth = 1;
    c.stroke();
    for (const p of [path[0]!, path[path.length - 1]!]) {
      c.fillStyle = rgba(theme.outline, 0.18);
      kit.circle(c, p.x, p.y, h * 0.32);
    }
  }
  for (const s of toys.saucers) {
    const { x, y, r, kick } = s.spec;
    // A cup sunk into the table: dark at the top-left where the rim shades it, light at the bottom-right.
    c.fillStyle = rgba(theme.accent, 0.18);
    kit.circle(c, x, y, r + 6);
    const hole = c.createRadialGradient(x - r * 0.25, y - r * 0.3, 1, x, y, r);
    hole.addColorStop(0, rgba(theme.outline, 0.55));
    hole.addColorStop(0.75, rgba(theme.outline, 0.3));
    hole.addColorStop(1, mix(theme.bgBottom, theme.outline, 0.2));
    c.fillStyle = hole;
    kit.circle(c, x, y, r);
    c.lineWidth = 2.5;
    c.strokeStyle = rgba(theme.outline, 0.55);
    c.beginPath();
    c.arc(x, y, r, Math.PI * 0.75, Math.PI * 1.75);
    c.stroke();
    c.strokeStyle = rgba(theme.highlight, 0.9);
    c.beginPath();
    c.arc(x, y, r, Math.PI * 1.75, Math.PI * 2.75);
    c.stroke();
    // Three small chevrons show which way it kicks.
    const a = Math.atan2(kick.y, kick.x);
    c.fillStyle = rgba(theme.accent, 0.55);
    for (let i = 0; i < 3; i++) {
      const d = r + 11 + i * 7;
      c.save();
      c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(a);
      c.beginPath();
      c.moveTo(3, 0);
      c.lineTo(-2.5, -4);
      c.lineTo(-2.5, 4);
      c.closePath();
      c.fill();
      c.restore();
    }
  }
}

/** Per world: the shot counts already celebrated, for the current table. */
const seen = new WeakMap<World, { table: Table; counts: Map<string, number> }>();

/** A burst and a points popup for each new saucer capture and moving-target hit. */
function celebrate({ world, theme, kit }: DrawFrame): void {
  let s = seen.get(world);
  if (!s || s.table !== world.table) {
    s = { table: world.table, counts: new Map() };
    seen.set(world, s);
  }
  const toys = toysOf(world);
  const multiplier = scoreMultiplier(world.game, world.multipliers);
  const check = (key: string, count: number, x: number, y: number, points: number) => {
    const before = s.counts.get(key) ?? 0;
    s.counts.set(key, count);
    if (count <= before) return;
    kit.burst(x, y, theme.accent, 16, 0.3);
    kit.popup(x, y - 22, `+${points * multiplier}`, mix(theme.accent, theme.text, 0.6));
  };
  for (const t of toys.saucers) check(`saucer:${t.spec.id}`, world.shots.saucer?.[t.spec.id] ?? 0, t.spec.x, t.spec.y, POINTS.saucer);
  for (const t of toys.movers) {
    const { x, y } = t.body.position;
    check(`mover:${t.spec.id}`, world.shots.mover?.[t.spec.id] ?? 0, x, y, POINTS.mover);
  }
}

/** Spinners, the saucer glow and the moving targets, every frame. */
function drawToys(c: CanvasRenderingContext2D, frame: DrawFrame): void {
  const { world, theme, kit, now, lit } = frame;
  const toys = toysOf(world);
  celebrate(frame);

  for (const s of toys.saucers) {
    const held = holding(world, s) !== null;
    const k = Math.max(held ? 1 : 0, lit(s.body.label));
    if (k <= 0) continue;
    const { x, y, r } = s.spec;
    const pulse = 0.5 + 0.5 * Math.sin(now / 90);
    kit.glow(c, theme.magic, 10 + 10 * pulse * k, 0.9);
    c.strokeStyle = rgba(theme.magic, 0.6 + 0.4 * pulse);
    c.lineWidth = 3;
    kit.circle(c, x, y, r + 1.5, false);
    kit.noGlow(c);
    // Little lights around the rim chase each other while the ball is held.
    for (let i = 0; i < 8; i++) {
      const a = now / 160 + (i * TAU) / 8;
      c.fillStyle = rgba(i % 2 ? theme.accent : WHITE, 0.9 * k);
      kit.circle(c, x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6), 2);
    }
  }

  for (const s of toys.spinners) {
    const { x, y, angle, width } = s.spec;
    // The plate turns about the axis across the lane: edge-on at rest, its face showing mid-turn.
    const theta = s.pos * Math.PI;
    const open = Math.abs(Math.sin(theta));
    const half = width / 2 - 3;
    const depth = 1.5 + 6.5 * open;
    const front = Math.floor(s.pos) % 2 === 0;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    // The axle and its two posts.
    c.strokeStyle = rgba(theme.outline, 0.6);
    kit.line(c, { x: -width / 2, y: 0 }, { x: width / 2, y: 0 }, 1.5);
    for (const px of [-width / 2, width / 2]) {
      kit.dropShadow(c, 2);
      c.fillStyle = mix(theme.paddle, theme.outline, 0.3);
      kit.circle(c, px, 0, 3.5);
      kit.noGlow(c);
      c.fillStyle = rgba(WHITE, 0.8);
      kit.circle(c, px - 1, -1, 1.2);
    }
    if (s.omega > 0) kit.glow(c, theme.accent, 4 + Math.min(10, s.omega / 3), 0.8);
    else kit.dropShadow(c, 2);
    const face = front ? theme.accent : mix(theme.accent, WHITE, 0.55);
    c.fillStyle = mix(face, theme.outline, 0.15 * (1 - open));
    c.beginPath();
    c.roundRect(-half, -depth, half * 2, depth * 2, Math.min(3, depth));
    c.fill();
    kit.noGlow(c);
    c.strokeStyle = rgba(theme.outline, 0.6);
    c.lineWidth = 1;
    c.stroke();
    if (open > 0.45) {
      // The face's stripe and heart catch the light as it turns.
      c.fillStyle = rgba(WHITE, 0.65 * open);
      c.fillRect(-half + 3, -depth + 1.2, half * 2 - 6, 1.2);
      c.fillStyle = front ? rgba(WHITE, 0.9) : theme.accent;
      drawSymbol(c, 'heart', 0, 0.5, 2.5 + 2.5 * open);
    }
    c.restore();
  }

  const symbol = LEVELS[world.game.level]!.symbol;
  for (const m of toys.movers) {
    const { w, h } = m.spec;
    const { x, y } = m.body.position;
    const k = lit(m.body.label);
    const radius = Math.min(w, h) / 2 - 1;
    if (k > 0) kit.glow(c, theme.accent, 8 + 16 * k, 0.9);
    else kit.dropShadow(c, 5);
    const g = c.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, mix(theme.target, WHITE, 0.7 - 0.3 * k));
    g.addColorStop(1, mix(theme.target, WHITE, 0.15 * (1 - k)));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2, w, h, radius);
    c.fill();
    kit.noGlow(c);
    c.strokeStyle = rgba(theme.outline, 0.55);
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = rgba(WHITE, 0.75);
    c.fillRect(x - w / 2 + radius * 0.8, y - h / 2 + 2.5, w - radius * 1.6, 1.5);
    drawSymbol(c, symbol, x, y + 1, h * 0.36 * (1 + 0.15 * k), Math.sin(now / 500) * 0.12);
  }
}

export const toysDrawing: Drawing = { backdrop: drawBackdrop, underBall: drawToys };
