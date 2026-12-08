/**
 * Pure geometry and rules for ramps (issue 1a): a smooth rail centre line, where a ball is along
 * it, the two rail edges, and whether a ball crossing a ramp mouth goes up. No Matter, no DOM.
 */
import type { Point, RampSpec } from './table';

/** A polyline with its cumulative lengths: `cum[i]` is the distance from the start to `points[i]`. */
export interface Measured {
  points: Point[];
  cum: number[];
  length: number;
}

export function measure(points: Point[]): Measured {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    cum.push(cum[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { points, cum, length: cum[cum.length - 1]! };
}

/**
 * A smooth curve through every control point (Catmull-Rom), sampled about every `spacing` px.
 * The first and last points are kept exactly.
 */
export function smooth(controls: Point[], spacing = 14): Point[] {
  if (controls.length < 3) return controls.map((p) => ({ ...p }));
  const out: Point[] = [{ ...controls[0]! }];
  for (let i = 0; i < controls.length - 1; i++) {
    const p0 = controls[Math.max(0, i - 1)]!;
    const p1 = controls[i]!;
    const p2 = controls[i + 1]!;
    const p3 = controls[Math.min(controls.length - 1, i + 2)]!;
    const n = Math.max(1, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / spacing));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

/** The closest point of a measured path to `p`. */
export interface Nearest {
  /** Segment index (`points[seg]` to `points[seg + 1]`). */
  seg: number;
  /** 0..1 along that segment. */
  t: number;
  point: Point;
  /** Distance travelled along the path to `point`. */
  s: number;
  /** Distance from `p` to `point`. */
  dist: number;
  /** Unit direction of the segment. */
  tangent: Point;
}

/** The point of segments `from`..`to` (inclusive, clamped) closest to `p`. */
export function nearest(path: Measured, p: Point, from = 0, to = path.points.length - 2): Nearest {
  const { points, cum } = path;
  const lo = Math.max(0, from);
  const hi = Math.min(points.length - 2, to);
  let best: Nearest | null = null;
  for (let i = lo; i <= hi; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const point = { x: a.x + dx * t, y: a.y + dy * t };
    const dist = Math.hypot(p.x - point.x, p.y - point.y);
    if (!best || dist < best.dist) {
      const len = Math.sqrt(len2);
      best = { seg: i, t, point, s: cum[i]! + len * t, dist, tangent: { x: dx / len, y: dy / len } };
    }
  }
  return best!;
}

/**
 * The two edges of a band along `points`: `halfWidth(i)` to the left and to the right of each
 * point (left = the left hand of someone walking along the path, in screen coordinates).
 */
export function offsetSides(points: Point[], halfWidth: (i: number) => number): [Point[], Point[]] {
  const left: Point[] = [];
  const right: Point[] = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // Screen y points down, so (dy, -dx) is to the left of the direction of travel.
    const nx = (b.y - a.y) / len;
    const ny = -(b.x - a.x) / len;
    const h = halfWidth(i);
    left.push({ x: p.x + nx * h, y: p.y + ny * h });
    right.push({ x: p.x - nx * h, y: p.y - ny * h });
  });
  return [left, right];
}

/** Unit vector of `v` (zero stays zero). */
export function unit(v: Point): Point {
  const len = Math.hypot(v.x, v.y);
  return len > 0 ? { x: v.x / len, y: v.y / len } : { x: 0, y: 0 };
}

/**
 * What a ball at `position` with `velocity` does as it touches a ramp mouth:
 * `outside` = its centre is beside the mouth, not in it; `wrong` = not moving into the ramp;
 * `slow` = moving in, but slower than `minSpeed` (it rolls back); `up` = it goes up the ramp.
 * Speed counts only along the entry direction.
 */
export type EntryResult = 'up' | 'slow' | 'wrong' | 'outside';

export function entryRule(ramp: Pick<RampSpec, 'entry' | 'minSpeed'>, position: Point, velocity: Point): EntryResult {
  const { a, b, direction } = ramp.entry;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const across = unit({ x: b.x - a.x, y: b.y - a.y });
  const half = Math.hypot(b.x - a.x, b.y - a.y) / 2;
  const lateral = (position.x - mid.x) * across.x + (position.y - mid.y) * across.y;
  if (Math.abs(lateral) > half) return 'outside';
  const d = unit(direction);
  const along = velocity.x * d.x + velocity.y * d.y;
  if (along <= 0) return 'wrong';
  return along >= ramp.minSpeed ? 'up' : 'slow';
}
