/**
 * Drawing for ramps and rails (issue 1a):
 * - backdrop: the ramp mouth, a tinted floor inside the V of walls behind it;
 * - underBall: a chasing, lit arrow on the table in front of each mouth;
 * - overBall: the raised rails (a clear floor with a long soft shadow between two candy rails),
 *   a glow along a ramp just made, then the balls riding a rail, drawn larger with a longer shadow.
 *
 * The rails never change during a level, so they are drawn once per table (and per canvas size and
 * colour mode) into a sprite lined up with the device pixels, and stamped every frame.
 */
import { POINTS } from '../config';
import { rampsOf, type Ramp } from '../ramps';
import { unit } from '../ramp-geometry';
import { scoreMultiplier } from '../scoring';
import type { Point } from '../table';
import { rgba } from '../theme';
import type { World } from '../world';
import type { DrawFrame, Drawing } from './hooks';

/** An upper-layer ball looks this much bigger than one on the table, and casts a longer shadow. */
const BALL_SCALE = 1.15;
const BALL_LIFT = 14;
const RAIL_WIDTH = 5;
/** Room around the rails for their shadows and glows, in table px. */
const MARGIN = 28;

interface Sprite {
  canvas: HTMLCanvasElement;
  /** What it was drawn for: the table, the theme (level and colour mode) and the canvas transform. */
  key: string;
  table: unknown;
  theme: unknown;
  /** Device pixel where its top-left corner goes. */
  x: number;
  y: number;
}

let sprite: Sprite | null = null;
const trails = new Map<unknown, Point[]>();
/** Ramps made so far on each world's table, to start a celebration for each new one. */
const madeSeen = new WeakMap<World, { table: unknown; count: number }>();

const madeCount = (world: World) => Object.values(world.shots.ramp ?? {}).reduce((a, b) => a + b, 0);

/** The mouth floor and its V of walls (static, into the cached backdrop). */
function drawMouths(c: CanvasRenderingContext2D, { world, theme, kit }: DrawFrame): void {
  for (const ramp of rampsOf(world)) {
    const [a, apex, b] = ramp.mouth;
    c.fillStyle = rgba(theme.accent, 0.2);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(apex.x, apex.y);
    c.lineTo(b.x, b.y);
    c.closePath();
    c.fill();
    kit.candyPath(c, [a, apex, b], 8, theme.walls[0]!);
  }
}

/** Three chevrons in front of each mouth, lighting up one after another towards it. */
function drawArrows(c: CanvasRenderingContext2D, { world, theme, kit, now, lit }: DrawFrame): void {
  for (const ramp of rampsOf(world)) {
    const { a, b, direction } = ramp.spec.entry;
    const d = unit(direction);
    const n = { x: -d.y, y: d.x };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const flash = lit(`ramp:${ramp.spec.id}`);
    const step = Math.floor(now / 220) % 3;
    c.lineWidth = 3.5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let k = 0; k < 3; k++) {
      const at = { x: mid.x - d.x * (22 + 13 * k), y: mid.y - d.y * (22 + 13 * k) };
      const on = flash > 0 || step === 2 - k;
      if (on) kit.glow(c, theme.accent, 8, 0.8);
      c.strokeStyle = on ? theme.accent : rgba(theme.accent, 0.3);
      c.beginPath();
      c.moveTo(at.x - d.x * 4 + n.x * 9, at.y - d.y * 4 + n.y * 9);
      c.lineTo(at.x + d.x * 5, at.y + d.y * 5);
      c.lineTo(at.x - d.x * 4 - n.x * 9, at.y - d.y * 4 - n.y * 9);
      c.stroke();
      if (on) kit.noGlow(c);
    }
  }
}

/** The rails of `ramps`, in table coordinates, on any context. */
function drawRails(c: CanvasRenderingContext2D, { theme, kit }: DrawFrame, ramps: readonly Ramp[]): void {
  for (const ramp of ramps) {
    const [left, right] = ramp.rails;
    // A clear floor, standing well off the table: its long shadow says "raised".
    c.beginPath();
    c.moveTo(left[0]!.x, left[0]!.y);
    for (const p of left.slice(1)) c.lineTo(p.x, p.y);
    for (const p of [...right].reverse()) c.lineTo(p.x, p.y);
    c.closePath();
    kit.dropShadow(c, 14, 0.3);
    c.fillStyle = rgba(theme.plastic, 0.55);
    c.fill();
    kit.noGlow(c);
    // Cross ties and a faint lane down the middle.
    c.strokeStyle = rgba(theme.outline, 0.12);
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 2; i < left.length - 1; i += 3) {
      c.moveTo(left[i]!.x, left[i]!.y);
      c.lineTo(right[i]!.x, right[i]!.y);
    }
    c.stroke();
    c.strokeStyle = rgba(theme.magic, 0.35);
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    const path = ramp.spec.path;
    c.moveTo(path[0]!.x, path[0]!.y);
    for (const p of path.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
    kit.candyPath(c, left, RAIL_WIDTH, theme.walls[0]!);
    kit.candyPath(c, right, RAIL_WIDTH, theme.walls[theme.walls.length - 1]!);
  }
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Stamps the rails sprite, drawing it first if the table or the canvas transform changed. */
function stampRails(c: CanvasRenderingContext2D, frame: DrawFrame, ramps: readonly Ramp[]): void {
  const m = c.getTransform() as Partial<DOMMatrix> | undefined;
  const t = { a: num(m?.a, 1), d: num(m?.d, 1), e: num(m?.e, 0), f: num(m?.f, 0) };
  const key = `${t.a},${t.d},${t.e},${t.f}`;
  const table = frame.world.table;
  if (!sprite || sprite.key !== key || sprite.table !== table || sprite.theme !== frame.theme) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const ramp of ramps)
      for (const p of [...ramp.rails[0], ...ramp.rails[1]]) {
        x0 = Math.min(x0, p.x - MARGIN);
        y0 = Math.min(y0, p.y - MARGIN);
        x1 = Math.max(x1, p.x + MARGIN);
        y1 = Math.max(y1, p.y + MARGIN);
      }
    const x = Math.floor(t.a * x0 + t.e);
    const y = Math.floor(t.d * y0 + t.f);
    const canvas = sprite?.canvas ?? document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(t.a * x1 + t.e) - x);
    canvas.height = Math.max(1, Math.ceil(t.d * y1 + t.f) - y);
    const g = canvas.getContext('2d')!;
    g.setTransform(t.a, 0, 0, t.d, t.e - x, t.f - y);
    drawRails(g, frame, ramps);
    sprite = { canvas, key, table, theme: frame.theme, x, y };
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(sprite.canvas, sprite.x, sprite.y);
  c.setTransform(t.a, 0, 0, t.d, t.e, t.f);
}

/** Rails over the table, a glow along a ramp just made, then the balls riding the rails. */
function drawUpperLayer(c: CanvasRenderingContext2D, frame: DrawFrame): void {
  const { world, theme, kit, now, lit } = frame;
  const ramps = rampsOf(world);
  if (ramps.length === 0) return;
  stampRails(c, frame, ramps);

  for (const ramp of ramps) {
    const k = lit(`ramp:${ramp.spec.id}`);
    if (k <= 0) continue;
    kit.glow(c, theme.magic, 14, 0.9 * k);
    c.globalAlpha = k;
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    const path = ramp.spec.path;
    c.moveTo(path[0]!.x, path[0]!.y);
    for (const p of path.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
    kit.noGlow(c);
    c.globalAlpha = 1;
  }

  // A new ramp made: sparkles and a cheer at its exit.
  const seen = madeSeen.get(world);
  const count = madeCount(world);
  if (seen && seen.table === world.table && count > seen.count) {
    for (const ramp of ramps) {
      if (lit(`ramp:${ramp.spec.id}`) <= 0) continue;
      const { x, y } = ramp.spec.exit.at;
      kit.burst(x, y, theme.accent, 16, 0.3);
      kit.popup(x - 40, y - 40, `RAMP +${POINTS.ramp * scoreMultiplier(world.game, world.multipliers)}`, theme.text, 22, 1400);
    }
  }
  madeSeen.set(world, { table: world.table, count });

  const riding = world.balls.filter((b) => b.layer === 'upper' && b.state !== 'parked');
  for (const ball of riding) {
    let trail = trails.get(ball.body);
    if (!trail) trails.set(ball.body, (trail = []));
    const { x, y } = ball.body.position;
    const last = trail[trail.length - 1];
    if (!last || last.x !== x || last.y !== y) {
      trail.push({ x, y });
      if (trail.length > 14) trail.shift();
    }
    kit.drawBall(c, ball, { now, trail, scale: BALL_SCALE, lift: BALL_LIFT });
  }
  for (const body of trails.keys()) if (!riding.some((b) => b.body === body)) trails.delete(body);
}

export const rampsDrawing: Drawing = {
  backdrop: drawMouths,
  underBall: drawArrows,
  overBall: drawUpperLayer,
};
