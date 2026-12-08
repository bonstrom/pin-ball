import Matter from 'matter-js';
import { TABLE } from './config';

const { Bodies } = Matter;

/**
 * Collision categories. `RAIL` is the raised second layer (ramps): only a ball on the upper layer
 * collides with it. `SENSOR_UPPER` is for sensors only an upper-layer ball triggers (ramp exits).
 */
export const CATEGORY = { TABLE: 1, BALL: 2, BULLET: 4, PADDLE: 8, GATE: 16, DOOR: 32, RAIL: 64, SENSOR_UPPER: 128 } as const;

export interface Point {
  x: number;
  y: number;
}

export interface Line {
  a: Point;
  b: Point;
  width: number;
}

export interface TargetSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
}

/**
 * A ramp (issue 1a): a ball crossing the mouth segment `entry.a`-`entry.b` in `entry.direction` at
 * `minSpeed` or more rides the raised rail along `path` and leaves at `exit.at` with `exit.velocity`.
 */
export interface RampSpec {
  id: string;
  entry: { a: Point; b: Point; direction: Point };
  minSpeed: number;
  /** Centre line of the rail. */
  path: Point[];
  exit: { at: Point; velocity: Point };
}

/** A spinner (issue 1b): a flat plate across a lane at (x, y), turned by `angle`, `width` wide. */
export interface SpinnerSpec {
  id: string;
  x: number;
  y: number;
  angle: number;
  width: number;
}

/** A saucer hole (issue 1b) of radius `r` that holds a slow ball and kicks it out with `kick`. */
export interface SaucerSpec {
  id: string;
  x: number;
  y: number;
  r: number;
  kick: Point;
}

/** A moving target (issue 1b), `w` × `h`, sliding back and forth along `path` once per `periodMs`. */
export interface MoverSpec {
  id: string;
  path: Point[];
  periodMs: number;
  w: number;
  h: number;
}

/** Everything that differs between levels. The frame (see `createTable`) is shared. */
export interface Layout {
  bumpers: { x: number; y: number; r: number }[];
  /**
   * Each slingshot is a triangle [top, bottom, tip]. The top→tip face is the kicker; it kicks
   * away from the bottom corner. The other two sides are plain walls.
   */
  slingshots: [Point, Point, Point][];
  /** Drop-target banks. Knocking down a whole bank scores the bank bonus and resets it. */
  targetBanks: TargetSpec[][];
  /** Rollover sensors (28 × 10). */
  rollovers: Point[];
  /** Extra walls: lane dividers, deflectors, guides. */
  walls: Line[];
  /** How the renderer draws this table's bumpers. */
  bumperStyle: BumperStyle;
  // Filled by later issues; `createTable` ignores them. Each spec's `id` is stable (missions refer to it).
  ramps?: RampSpec[];
  spinners?: SpinnerSpec[];
  saucers?: SaucerSpec[];
  movers?: MoverSpec[];
  /** The pony special on this table (issue 3b), inside the table's `SPECIAL_ZONES` entry. */
  special?: SpecialSpec;
}

/**
 * One pony special per table (issue 3b; the rules live in `src/specials/`). None is a body the ball
 * bounces off: each one is a sensor or a force worked out from positions, inside its zone.
 */
export type SpecialSpec =
  /** Butterflies drifting on slow curves inside `area`; the ball (or the sparkle) catches them. */
  | { kind: 'butterflies'; area: { x: number; y: number; w: number; h: number }; count: number }
  /** Every `everyHits`-th ball hit on the bumpers `tree` drops an apple from `fromY` to `toY`, between `x0` and `x1`. */
  | { kind: 'apple'; tree: number[]; everyHits: number; x0: number; x1: number; fromY: number; toY: number }
  /** A balloon tied at `at` lifts a touching ball to `topY` and lets it go with `release`. */
  | { kind: 'balloon'; at: Point; r: number; topY: number; release: Point }
  /** A prism at `at` that the ball (or the sparkle) rolls over to light double points. */
  | { kind: 'prism'; at: Point; r: number }
  /** Wind gusts over the table above `maxY`; `streaks` are where the streaks are drawn. */
  | { kind: 'wind'; maxY: number; streaks: { x: number; y: number; w: number; h: number }[] }
  /** A star magnet at `at` pulling balls within `r` into an orbit of radius `orbit`. */
  | { kind: 'magnet'; at: Point; r: number; orbit: number };

export type SpecialKind = SpecialSpec['kind'];

export type BumperStyle = 'flower' | 'apple' | 'balloon' | 'gem' | 'cloud' | 'star';

export interface Table {
  bodies: Matter.Body[];
  walls: Line[];
  /** One-way gate at the top of the plunger lane. */
  gate: { line: Line; body: Matter.Body };
  /** The level exit at the top of the dome: a blocker plugging the gap and a sensor just outside it. */
  door: { line: Line; body: Matter.Body; sensor: Matter.Body };
  bumpers: { x: number; y: number; r: number; body: Matter.Body }[];
  slingshots: { corners: [Point, Point, Point]; normal: Point; body: Matter.Body }[];
  targets: (TargetSpec & { bank: number; index: number; body: Matter.Body })[];
  /** Number of targets in each bank. */
  bankSizes: number[];
  rollovers: { x: number; y: number; body: Matter.Body }[];
  bumperStyle: BumperStyle;
}

export const pt = (x: number, y: number): Point => ({ x, y });

/** Horizontal centre of the dome (the door sits at its apex). */
export const DOME_CX = (TABLE.left + TABLE.right) / 2;
const DOME_CY = 230;
const DOME_RX = (TABLE.right - TABLE.left) / 2;
const DOME_RY = 210;
const OUTER_WIDTH = 14;
/** Half-width of the door gap between wall endpoints. The rounded wall ends narrow it by OUTER_WIDTH. */
const DOOR_HALF = 27;

/** y of the dome at x. */
const domeY = (x: number) => DOME_CY - DOME_RY * Math.sqrt(Math.max(0, 1 - ((x - DOME_CX) / DOME_RX) ** 2));

export const DOOR = {
  x: DOME_CX,
  y: domeY(DOME_CX + DOOR_HALF),
  /** Clear opening a ball passes through. */
  opening: 2 * DOOR_HALF - OUTER_WIDTH,
  /** Where the final target appears on the last level: below the path a plunger launch takes over the dome. */
  finalTarget: { x: DOME_CX, y: 88, r: 18 },
} as const;

/** A static capsule-like wall from a to b. */
function segment(line: Line, options: Matter.IChamferableBodyDefinition = {}): Matter.Body {
  const { a, b, width } = line;
  const length = Math.hypot(b.x - a.x, b.y - a.y) + width;
  return Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, length, width, {
    isStatic: true,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    chamfer: { radius: width / 2 - 0.5 },
    label: 'wall',
    ...options,
  });
}

export function polyline(points: Point[], width: number): Line[] {
  return points.slice(1).map((b, i) => ({ a: points[i]!, b, width }));
}

/** Mirrors a point across the playfield centre (excludes the plunger lane). */
export const mirror = (p: Point): Point => pt(2 * TABLE.centerX - p.x, p.y);

/** The two halves of the dome, left and right of the door gap, offset outwards like the side walls. */
function domeHalves(): [Point[], Point[]] {
  const steps = 36;
  const outward = (p: Point) => pt(p.x + Math.sign(p.x - DOME_CX) * 5, p.y);
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = Math.PI + (Math.PI * i) / steps;
    const p = pt(DOME_CX + DOME_RX * Math.cos(t), DOME_CY + DOME_RY * Math.sin(t));
    if (p.x < DOME_CX - DOOR_HALF) left.push(outward(p));
    else if (p.x > DOME_CX + DOOR_HALF) right.push(outward(p));
  }
  // The gap ends sit exactly ±DOOR_HALF from the centre (no outward offset), matching the door blocker.
  left.push(pt(DOME_CX - DOOR_HALF, DOOR.y));
  right.unshift(pt(DOME_CX + DOOR_HALF, DOOR.y));
  return [left, right];
}

export function createTable(layout: Layout): Table {
  const { left, right, laneWallX, height } = TABLE;

  const [domeLeft, domeRight] = domeHalves();
  // Outer walls are thick and sit just outside the playing edge.
  const outer = [
    ...polyline([pt(left - 5, height + 20), ...domeLeft], OUTER_WIDTH),
    ...polyline([...domeRight, pt(right + 5, height + 20)], OUTER_WIDTH),
  ];

  // Ends 4px above the pivot so its surface is flush with the thicker flipper (no ledge to rest on).
  const guide = [pt(56, 665), pt(56, 741.7), pt(159, 795.5)];
  const walls: Line[] = [
    ...outer,
    // Plunger lane wall.
    { a: pt(laneWallX, 255), b: pt(laneWallX, height + 20), width: 10 },
    // Inlane / outlane guides.
    ...polyline(guide, 8),
    ...polyline(guide.map(mirror), 8),
    ...layout.walls,
  ];

  const bodies: Matter.Body[] = walls.map((line) => segment(line));

  const gateLine: Line = { a: pt(laneWallX, 255), b: pt(right + 2, 208), width: 8 };
  const gate = {
    line: gateLine,
    body: segment(gateLine, { label: 'gate', collisionFilter: { category: CATEGORY.GATE } }),
  };
  bodies.push(gate.body);

  const doorLine: Line = { a: pt(DOME_CX - DOOR_HALF, DOOR.y), b: pt(DOME_CX + DOOR_HALF, DOOR.y), width: OUTER_WIDTH };
  const door = {
    line: doorLine,
    body: segment(doorLine, { label: 'door', collisionFilter: { category: CATEGORY.DOOR } }),
    // Above the blocker: a ball bouncing off the closed door can't reach it.
    sensor: Bodies.rectangle(DOME_CX, DOOR.y - 14, DOOR.opening, 12, {
      isStatic: true,
      isSensor: true,
      label: 'door-sensor',
    }),
  };
  bodies.push(door.body, door.sensor);

  // Plunger face: the floor of the lane.
  bodies.push(
    Bodies.rectangle((laneWallX + right) / 2, 880, right - laneWallX, 38, { isStatic: true, label: 'plunger' }),
  );

  bodies.push(
    Bodies.rectangle((left + laneWallX) / 2, height + 20, laneWallX - left, 40, {
      isStatic: true,
      isSensor: true,
      label: 'drain',
    }),
  );

  const bumpers = layout.bumpers.map((b, i) => {
    const body = Bodies.circle(b.x, b.y, b.r, { isStatic: true, label: `bumper:${i}` }, 32);
    bodies.push(body);
    return { ...b, body };
  });

  const slingshots = layout.slingshots.map((corners, i) => {
    const [top, bottom, tip] = corners;
    const plain: Line[] = [
      { a: top, b: bottom, width: 8 },
      { a: bottom, b: tip, width: 8 },
    ];
    walls.push(...plain);
    bodies.push(...plain.map((line) => segment(line)));
    const dx = tip.x - top.x;
    const dy = tip.y - top.y;
    const len = Math.hypot(dx, dy);
    // Perpendicular to the kicker face, pointing away from the bottom corner.
    let normal = pt(dy / len, -dx / len);
    if ((bottom.x - top.x) * normal.x + (bottom.y - top.y) * normal.y > 0) normal = pt(-normal.x, -normal.y);
    const body = segment({ a: top, b: tip, width: 8 }, { label: `slingshot:${i}` });
    bodies.push(body);
    return { corners, normal, body };
  });

  const targets = layout.targetBanks.flatMap((bank, b) =>
    bank.map((t, i) => {
      const body = Bodies.rectangle(t.x, t.y, t.w, t.h, { isStatic: true, angle: t.angle, label: `target:${b}:${i}` });
      bodies.push(body);
      return { ...t, bank: b, index: i, body };
    }),
  );

  const rollovers = layout.rollovers.map((r, i) => {
    const body = Bodies.rectangle(r.x, r.y, 28, 10, { isStatic: true, isSensor: true, label: `rollover:${i}` });
    bodies.push(body);
    return { x: r.x, y: r.y, body };
  });

  return {
    bodies,
    walls,
    gate,
    door,
    bumpers,
    slingshots,
    targets,
    bankSizes: layout.targetBanks.map((b) => b.length),
    rollovers,
    bumperStyle: layout.bumperStyle,
  };
}
