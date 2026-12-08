/**
 * Per-level table layouts, indexed like LEVELS.
 *
 * Rules every layout keeps (checked by layouts.test.ts):
 * - nothing in the flipper area (below y ≈ 640 between the guides), the plunger lane, or the
 *   orbit along the top of the dome that a plunger launch follows;
 * - the region under the door (x 250–350, y < 105) stays clear, so a ball can reach the door,
 *   and on the final level the star target fits there;
 * - no resting pockets: gaps are either wider than the ball or narrower than it;
 * - ramps (issue 1a): every mouth is reachable by a flipper shot, and every exit point is clear
 *   of lower-layer bodies.
 */
import { TABLE } from './config';
import { LEVELS } from './levels';
import { smooth } from './ramp-geometry';
import { mirror, pt, type Layout, type Line, type Point, type TargetSpec } from './table';

const { left, laneWallX } = TABLE;

/** The classic slingshots above the flippers, shared by every table. */
const LEFT_SLING: [Point, Point, Point] = [pt(114, 655), pt(114, 727), pt(160, 752)];
const SLINGSHOTS: [Point, Point, Point][] = [LEFT_SLING, LEFT_SLING.map(mirror) as [Point, Point, Point]];

/**
 * Throw a ball running down a side wall back into play, not into the outlane: one on the left
 * wall, one on the plunger-lane wall just below the gate.
 */
const DEFLECTORS: Line[] = [
  { a: pt(left, 285), b: pt(58, 332), width: 8 },
  { a: pt(58, 332), b: pt(left, 352), width: 8 },
  { a: pt(laneWallX, 285), b: pt(laneWallX - 38, 332), width: 8 },
  { a: pt(laneWallX - 38, 332), b: pt(laneWallX, 352), width: 8 },
];

const TARGET = { w: 36, h: 10 };

/** A straight, slanted row of `n` drop targets starting at (x, y), each `dx`, `dy` further on. */
function row(x: number, y: number, dx: number, dy: number, n: number): TargetSpec[] {
  const angle = Math.atan2(dy, dx);
  return Array.from({ length: n }, (_, i) => ({ x: x + i * dx, y: y + i * dy, ...TARGET, angle }));
}

const mirrorRow = (bank: TargetSpec[]): TargetSpec[] =>
  bank.map((t) => ({ ...mirror(t), w: t.w, h: t.h, angle: -t.angle })).reverse();

/** Rollover lanes: a sensor centred in each lane, with dividers between and around them. */
function lanes(centers: number[], top: number, bottom: number): Pick<Layout, 'rollovers' | 'walls'> {
  const half = (centers[1]! - centers[0]!) / 2;
  const dividers = [centers[0]! - half, ...centers.map((c) => c + half)];
  return {
    rollovers: centers.map((x) => pt(x, (top + bottom) / 2)),
    walls: dividers.map((x) => ({ a: pt(x, top), b: pt(x, bottom), width: 8 })),
  };
}

const bumper = (x: number, y: number, r: number) => ({ x, y, r });

/** The left bank of the original table. */
const CLASSIC_BANK = row(72, 430, 42, 16, 4);

/** The original Neon Pinball layout. */
export const CLASSIC: Layout = (() => {
  const top = lanes([230.5, 277.5, 324.5], 118, 165);
  return {
    bumpers: [bumper(205, 255, 28), bumper(350, 255, 28), bumper(TABLE.centerX, 345, 28)],
    slingshots: SLINGSHOTS,
    targetBanks: [CLASSIC_BANK],
    rollovers: top.rollovers,
    walls: [...DEFLECTORS, ...top.walls],
    bumperStyle: 'flower',
  };
})();

/**
 * Buttercup: open and gentle. Few, big, well-spaced flower bumpers and a wide-open way to the door.
 * One ramp (issue 1a): its mouth sits on the left flipper's natural shot line (up and a little
 * left, x 100-160 at y 500); the rail climbs over the left bumper, arcs under the top lanes and
 * comes down the right side into the right inlane.
 */
const BUTTERCUP: Layout = (() => {
  const top = lanes([140, 187, 234], 125, 170);
  const shotLine = pt(-0.4, -0.92);
  const across = pt(0.92, -0.4);
  const mouth = pt(130, 500);
  const exit = pt(472, 628);
  return {
    bumpers: [bumper(170, 300, 32), bumper(390, 300, 32), bumper(280, 420, 30)],
    slingshots: SLINGSHOTS,
    targetBanks: [mirrorRow(row(72, 470, 42, 16, 3))],
    rollovers: top.rollovers,
    walls: [...DEFLECTORS, ...top.walls],
    bumperStyle: 'flower',
    ramps: [
      {
        id: 'left-ramp',
        entry: {
          a: pt(mouth.x - across.x * 30, mouth.y - across.y * 30),
          b: pt(mouth.x + across.x * 30, mouth.y + across.y * 30),
          direction: shotLine,
        },
        minSpeed: 14,
        path: smooth([
          mouth,
          pt(114, 430),
          pt(125, 360),
          pt(160, 290),
          pt(215, 235),
          pt(300, 210),
          pt(385, 225),
          pt(455, 265),
          pt(500, 330),
          pt(515, 420),
          pt(508, 520),
          pt(485, 590),
          exit,
        ]),
        exit: { at: exit, velocity: pt(-1, 3) },
      },
    ],
  };
})();

/** Cider: an apple tree of bumpers on the left, a bank of apples on each side. */
const CIDER: Layout = (() => {
  const top = lanes([300, 348], 125, 170);
  return {
    bumpers: [bumper(135, 245, 26), bumper(205, 205, 26), bumper(215, 290, 26), bumper(395, 300, 28)],
    slingshots: SLINGSHOTS,
    targetBanks: [CLASSIC_BANK, mirrorRow(row(72, 440, 42, 16, 3))],
    rollovers: top.rollovers,
    walls: [...DEFLECTORS, ...top.walls],
    bumperStyle: 'apple',
    // Toys (issue 1b): a spinner at the top of the right-hand lane, a saucer left of the apple
    // tree, and a target sliding across the middle, between the bumpers and the banks.
    spinners: [{ id: 'lane', x: 348, y: 132, angle: 0, width: 38 }],
    saucers: [{ id: 'tree', x: 112, y: 172, r: 17, kick: pt(6.5, 2.5) }],
    movers: [{ id: 'middle', path: [pt(140, 372), pt(415, 372)], periodMs: 5200, w: 46, h: 24 }],
  };
})();

/** Confetti: a party of small balloon bumpers bouncing the ball around. */
const CONFETTI: Layout = (() => {
  const top = lanes([205, 252], 135, 180);
  return {
    bumpers: [
      bumper(130, 270, 22),
      bumper(205, 335, 22),
      bumper(415, 255, 22),
      bumper(440, 355, 22),
      bumper(365, 335, 22),
      bumper(150, 430, 20),
    ],
    slingshots: SLINGSHOTS,
    targetBanks: [mirrorRow(row(72, 480, 42, 16, 3))],
    rollovers: top.rollovers,
    walls: [...DEFLECTORS, ...top.walls],
    bumperStyle: 'balloon',
  };
})();

/** Crystal: gems everywhere. Two side banks and a top bank of diamonds, three gem bumpers. */
const CRYSTAL: Layout = {
  bumpers: [bumper(170, 300, 25), bumper(390, 290, 25), bumper(445, 190, 20)],
  slingshots: SLINGSHOTS,
  targetBanks: [CLASSIC_BANK, mirrorRow(CLASSIC_BANK), row(80, 200, 40, 20, 3)],
  rollovers: [pt(420, 175)],
  walls: [...DEFLECTORS, { a: pt(400, 150), b: pt(400, 200), width: 8 }, { a: pt(440, 150), b: pt(440, 200), width: 8 }],
  bumperStyle: 'gem',
};

/**
 * Gale: speed. A narrowing funnel of rails points straight at the door; the bumpers sit
 * outside it, so getting in takes a well-aimed shot.
 */
const GALE: Layout = (() => {
  const rail = (x1: number, y1: number, x2: number, y2: number): Line => ({ a: pt(x1, y1), b: pt(x2, y2), width: 8 });
  return {
    bumpers: [bumper(115, 230, 24), bumper(150, 400, 22), bumper(445, 360, 22)],
    slingshots: SLINGSHOTS,
    targetBanks: [mirrorRow(row(110, 520, 40, 14, 3))],
    rollovers: [pt(300, 300), pt(300, 200)],
    walls: [...DEFLECTORS, rail(215, 420, 255, 170), rail(390, 420, 345, 170)],
    bumperStyle: 'cloud',
  };
})();

/** Nova: a balanced, demanding table; the star target appears under the door. */
const NOVA: Layout = (() => {
  const top = lanes([160, 205], 150, 195);
  return {
    bumpers: [bumper(195, 280, 26), bumper(375, 260, 26), bumper(285, 360, 26)],
    slingshots: SLINGSHOTS,
    targetBanks: [CLASSIC_BANK, mirrorRow(row(72, 440, 42, 16, 3))],
    rollovers: top.rollovers,
    walls: [...DEFLECTORS, ...top.walls],
    bumperStyle: 'star',
  };
})();

export const LAYOUTS: readonly Layout[] = [BUTTERCUP, CIDER, CONFETTI, CRYSTAL, GALE, NOVA];

if (LAYOUTS.length !== LEVELS.length) throw new Error('One layout per level');
