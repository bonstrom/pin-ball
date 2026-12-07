import Matter from 'matter-js';
import { TABLE } from './config';

const { Bodies } = Matter;

export const CATEGORY = { TABLE: 1, BALL: 2, BULLET: 4, PADDLE: 8, GATE: 16 } as const;

export interface Point {
  x: number;
  y: number;
}

export interface Line {
  a: Point;
  b: Point;
  width: number;
}

export interface Table {
  bodies: Matter.Body[];
  walls: Line[];
  /** One-way gate at the top of the plunger lane. */
  gate: { line: Line; body: Matter.Body };
  bumpers: { x: number; y: number; r: number; body: Matter.Body }[];
  slingshots: { corners: [Point, Point, Point]; normal: Point; body: Matter.Body }[];
  targets: { x: number; y: number; w: number; h: number; angle: number; body: Matter.Body }[];
  rollovers: { x: number; y: number; body: Matter.Body }[];
}

const pt = (x: number, y: number): Point => ({ x, y });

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

function polyline(points: Point[], width: number): Line[] {
  return points.slice(1).map((b, i) => ({ a: points[i]!, b, width }));
}

/** Elliptical dome joining the tops of the side walls. */
function dome(): Point[] {
  const cx = (TABLE.left + TABLE.right) / 2;
  const rx = (TABLE.right - TABLE.left) / 2;
  const cy = 230;
  const ry = 210;
  const steps = 36;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = Math.PI + (Math.PI * i) / steps;
    return pt(cx + rx * Math.cos(t), cy + ry * Math.sin(t));
  });
}

export function createTable(): Table {
  const { left, right, laneWallX, centerX, height } = TABLE;
  const mirror = (p: Point): Point => pt(2 * centerX - p.x, p.y);

  // Outer walls are thick and sit just outside the playing edge.
  const outer = polyline([pt(left - 5, height + 20), ...dome().map((p) => pt(p.x + Math.sign(p.x - 300) * 5, p.y)), pt(right + 5, height + 20)], 14);

  // Ends 4px above the pivot so its surface is flush with the thicker flipper (no ledge to rest on).
  const guide = [pt(70, 665), pt(70, 749), pt(159, 795.5)];
  const walls: Line[] = [
    ...outer,
    // Plunger lane wall.
    { a: pt(laneWallX, 255), b: pt(laneWallX, height + 20), width: 10 },
    // Inlane / outlane guides.
    ...polyline(guide, 8),
    ...polyline(guide.map(mirror), 8),
    // Deflector: throws a ball orbiting down the left wall back into play, not into the outlane.
    ...polyline([pt(left, 285), pt(58, 332), pt(left, 352)], 8),
    // Rollover lane dividers.
    ...[207, 254, 301, 348].map((x) => ({ a: pt(x, 118), b: pt(x, 165), width: 8 })),
  ];

  const bodies: Matter.Body[] = walls.map((line) => segment(line));

  const gateLine: Line = { a: pt(laneWallX, 255), b: pt(right + 2, 208), width: 8 };
  const gate = {
    line: gateLine,
    body: segment(gateLine, { label: 'gate', collisionFilter: { category: CATEGORY.GATE } }),
  };
  bodies.push(gate.body);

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

  const bumpers = [pt(205, 255), pt(350, 255), pt(centerX, 345)].map((p, i) => {
    const r = 28;
    const body = Bodies.circle(p.x, p.y, r, { isStatic: true, label: `bumper:${i}` }, 32);
    bodies.push(body);
    return { x: p.x, y: p.y, r, body };
  });

  const leftSling: [Point, Point, Point] = [pt(114, 655), pt(114, 727), pt(160, 752)];
  const slingshots = [leftSling, leftSling.map(mirror) as [Point, Point, Point]].map((corners, i) => {
    const [top, bottom, tip] = corners;
    // The long face (top -> tip) is the kicker; the other two sides are plain walls.
    const plain: Line[] = [
      { a: top, b: bottom, width: 8 },
      { a: bottom, b: tip, width: 8 },
    ];
    walls.push(...plain);
    bodies.push(...plain.map((line) => segment(line)));
    const dx = tip.x - top.x;
    const dy = tip.y - top.y;
    const len = Math.hypot(dx, dy);
    const side = i === 0 ? 1 : -1;
    const normal = pt((side * dy) / len, (-side * dx) / len);
    const body = segment({ a: top, b: tip, width: 8 }, { label: `slingshot:${i}` });
    bodies.push(body);
    return { corners, normal, body };
  });

  // Drop targets in a slanted row, so a ball can't rest on top of them.
  const angle = Math.atan2(16, 42);
  const targets = [0, 1, 2, 3].map((i) => {
    const t = { x: 72 + i * 42, y: 430 + i * 16, w: 36, h: 10, angle };
    const body = Bodies.rectangle(t.x, t.y, t.w, t.h, { isStatic: true, angle, label: `target:${i}` });
    bodies.push(body);
    return { ...t, body };
  });

  const rollovers = [230.5, 277.5, 324.5].map((x, i) => {
    const y = 142;
    const body = Bodies.rectangle(x, y, 28, 10, { isStatic: true, isSensor: true, label: `rollover:${i}` });
    bodies.push(body);
    return { x, y, body };
  });

  return { bodies, walls, gate, bumpers, slingshots, targets, rollovers };
}
