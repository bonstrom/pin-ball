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
 * Added by issue 2a:
 * - no ramp exit or saucer kick feeds an outlane; rails stay off the flippers, the door and the HUD;
 * - nothing the player aims at (bumpers, targets, rollovers, toys, ramp mouths) lies under the
 *   popup slot (`POPUP_SLOT` in `src/render/hooks.ts`: x 117.5–437.5, y 440–590), where banners,
 *   the combo popup and the bonus card are drawn;
 * - every rollover is a skill-shot lane (issue 1d lights them in turn), and each one is reached
 *   straight from the plunger by a band of pulls at least 6 frames wide;
 * - each table keeps a zone empty at table level for its pony special (issue 3b): `SPECIAL_ZONES`.
 *
 * The top of most tables is built from the same parts, because the plunger decides where a
 * launched ball falls: a full pull rides the whole dome and comes down the left wall (the orbit
 * lane), and medium pulls leave the dome early and fall somewhere across the top, about 30 px
 * further left per frame of pull. Funnels catch a whole stretch of those falls and lead them
 * onto one rollover each, so each lane is won by a band of pulls, not one exact frame.
 */
import { TABLE } from './config';
import { LEVELS } from './levels';
import { smooth } from './ramp-geometry';
import { mirror, polyline, pt, type Layout, type Line, type Point, type RampSpec, type TargetSpec } from './table';

const { left, laneWallX } = TABLE;

/** The classic slingshots above the flippers, shared by every table. */
const LEFT_SLING: [Point, Point, Point] = [pt(114, 655), pt(114, 727), pt(160, 752)];
const SLINGSHOTS: [Point, Point, Point][] = [LEFT_SLING, LEFT_SLING.map(mirror) as [Point, Point, Point]];

/**
 * Throw a ball running down a side wall back into play, not into the outlane: one on the left
 * wall, one on the plunger-lane wall just below the gate.
 */
const LEFT_DEFLECTOR: Line[] = [
  { a: pt(left, 285), b: pt(58, 332), width: 8 },
  { a: pt(58, 332), b: pt(left, 352), width: 8 },
];
const RIGHT_DEFLECTOR: Line[] = [
  { a: pt(laneWallX, 285), b: pt(laneWallX - 38, 332), width: 8 },
  { a: pt(laneWallX - 38, 332), b: pt(laneWallX, 352), width: 8 },
];
const DEFLECTORS: Line[] = [...LEFT_DEFLECTOR, ...RIGHT_DEFLECTOR];

const TARGET = { w: 36, h: 10 };

/** A straight, slanted row of `n` drop targets starting at (x, y), each `dx`, `dy` further on. */
function row(x: number, y: number, dx: number, dy: number, n: number): TargetSpec[] {
  const angle = Math.atan2(dy, dx);
  return Array.from({ length: n }, (_, i) => ({ x: x + i * dx, y: y + i * dy, ...TARGET, angle }));
}

const mirrorRow = (bank: TargetSpec[]): TargetSpec[] =>
  bank.map((t) => ({ ...mirror(t), w: t.w, h: t.h, angle: -t.angle })).reverse();

const bumper = (x: number, y: number, r: number) => ({ x, y, r });

/**
 * A funnel lane: two walls (polylines, top first) catch a ball falling anywhere between their
 * tops and lead it through the gap between their last points onto a rollover just below.
 */
function funnel(leftWall: Point[], rightWall: Point[]): { walls: Line[]; rollover: Point } {
  const a = leftWall[leftWall.length - 1]!;
  const b = rightWall[rightWall.length - 1]!;
  return {
    walls: [...polyline(leftWall, 8), ...polyline(rightWall, 8)],
    rollover: pt((a.x + b.x) / 2, Math.max(a.y, b.y) + 14),
  };
}

/**
 * The orbit lane: a full plunger pull rides the whole dome and comes down the left wall over
 * this rollover (pulls of about 40 frames and more). The divider makes it read as a lane.
 */
const ORBIT_LANE = { rollover: pt(42, 210), walls: [{ a: pt(76, 185), b: pt(76, 235), width: 8 }] as Line[] };

/**
 * The left funnel catches the falls of pulls of about 34-39 frames (x 104-286 at y 150). Its
 * left wall starts with a steep lip, so a ball still moving left bounces back in.
 */
const LEFT_FUNNEL = funnel([pt(104, 138), pt(112, 168), pt(180, 196)], [pt(286, 150), pt(220, 196)]);
/** The right funnel catches pulls of about 28-33 frames (x 294-515 at y 150). */
const RIGHT_FUNNEL = funnel([pt(294, 150), pt(385, 196)], [pt(515, 150), pt(425, 196)]);

/**
 * A ramp whose mouth is centred at `mouth`, `width` wide, facing `direction`; the rail runs
 * through `controls` (smoothed) and drops the ball at `exit` with `velocity`.
 */
function ramp(id: string, mouth: Point, direction: Point, width: number, controls: Point[], exit: Point, velocity: Point): RampSpec {
  const len = Math.hypot(direction.x, direction.y);
  const d = pt(direction.x / len, direction.y / len);
  const across = pt(-d.y, d.x);
  const half = width / 2;
  return {
    id,
    entry: { a: pt(mouth.x - across.x * half, mouth.y - across.y * half), b: pt(mouth.x + across.x * half, mouth.y + across.y * half), direction: d },
    minSpeed: 14,
    path: smooth([mouth, ...controls, exit]),
    exit: { at: exit, velocity },
  };
}

/** Where a rail drops the ball over each inlane, and how it leaves (towards the flipper). */
const LEFT_INLANE = { at: pt(84, 628), velocity: pt(1, 3) };
const RIGHT_INLANE = { at: pt(472, 628), velocity: pt(-1, 3) };
/** Where a rail drops the ball into a top funnel or the orbit lane, from above. */
const RIGHT_FUNNEL_DROP = { at: pt(462, 140), velocity: pt(-2, 1) };
const ORBIT_DROP = { at: pt(54, 170), velocity: pt(-1, 2) };

/**
 * The flippers' cross shots meet a mouth here: the left flipper's shot up and a little left, and
 * its mirror. Each mouth stays left (right) of the popup slot.
 */
const LEFT_MOUTH = pt(92, 440);
const LEFT_SHOT = pt(-0.342, -0.94);
const RIGHT_MOUTH = mirror(LEFT_MOUTH);
const RIGHT_SHOT = pt(0.342, -0.94);
const MOUTH_WIDTH = 64;

/** A rectangle in table coordinates. */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A circle in table coordinates. */
export interface Circle {
  x: number;
  y: number;
  r: number;
}

/**
 * Buttercup: open and gentle. Three big flower bumpers, one saucer, one easy ramp and a wide-open
 * way up to the door, with open air across the middle for the butterflies.
 *
 * Floor plan (x, y ranges):
 * - top lanes: orbit lane x 20-80 (rollover 0 at 42, 210), right funnel x 294-515, y 150-215
 *   (rollover 1 at 405, 210)
 * - the way to the door: x 90-290, y 30-230 open (no left funnel on this table)
 * - bumpers: left (165, 315) r 30, centre (280, 302) r 26, right (395, 315) r 30, y 276-345
 * - butterflies (reserved): x 140-440, y 350-435
 * - saucer `side-saucer` (462, 388) r 17, on the right under the rail, kicking left across the
 *   middle (-6, -1)
 * - `left-ramp`: mouth x 62-122, y 429-451 (the left flipper's cross shot); the rail climbs the
 *   left side, runs above the bumpers (y 226-280) and below the lanes, then down the right wall
 *   (x 494-538) into the right inlane
 * - right bank: three targets x 434-502, y 447-525, facing the left flipper
 * - popup slot x 117.5-437.5, y 440-590: nothing
 */
const BUTTERCUP: Layout = {
  bumpers: [bumper(165, 315, 30), bumper(395, 315, 30), bumper(280, 302, 26)],
  slingshots: SLINGSHOTS,
  targetBanks: [row(452, 452, 16, 34, 3)],
  rollovers: [ORBIT_LANE.rollover, RIGHT_FUNNEL.rollover],
  walls: [...DEFLECTORS, ...ORBIT_LANE.walls, ...RIGHT_FUNNEL.walls],
  bumperStyle: 'flower',
  special: { kind: 'butterflies', area: { x: 140, y: 350, w: 300, h: 85 }, count: 3 },
  saucers: [{ id: 'side-saucer', x: 462, y: 388, r: 17, kick: pt(-6, -1) }],
  ramps: [
    ramp(
      'left-ramp',
      LEFT_MOUTH,
      LEFT_SHOT,
      MOUTH_WIDTH,
      [pt(78, 385), pt(90, 330), pt(118, 290), pt(165, 262), pt(220, 248), pt(310, 244), pt(400, 252), pt(470, 274), pt(512, 330), pt(520, 430), pt(514, 530), pt(494, 592)],
      RIGHT_INLANE.at,
      RIGHT_INLANE.velocity,
    ),
  ],
};

/**
 * Cider: an apple tree of bumpers on the upper left, the toys of issue 1b and a ramp on the right
 * that brings the ball back to the left inlane.
 *
 * Floor plan:
 * - top lanes: orbit lane x 20-80 (rollover 0), right funnel x 294-515 (rollover 1 at 405, 210)
 *   with the spinner `lane` in its throat (405, 236)
 * - apple tree: bumpers (140, 255), (210, 215), (225, 288), r 26; saucer `tree` (112, 172)
 * - the apple's fall line (reserved): x 150-240, y 365-640, straight under the tree
 * - right bumper (400, 285) r 28
 * - mover `middle` along y 382, x 265-385
 * - `right-ramp`: mouth x 433-493, y 429-451 (the left flipper's shot up the right); the rail
 *   climbs the right side, crosses the table at y 320-360 under the tree and comes down the
 *   left wall (x 20-58) into the left inlane
 * - left bank: three targets x 54-122, y 447-525, facing the right flipper
 */
const CIDER: Layout = {
  bumpers: [bumper(140, 255, 26), bumper(210, 215, 26), bumper(225, 288, 26), bumper(400, 285, 28)],
  slingshots: SLINGSHOTS,
  targetBanks: [mirrorRow(row(452, 452, 16, 34, 3))],
  rollovers: [ORBIT_LANE.rollover, RIGHT_FUNNEL.rollover],
  walls: [...DEFLECTORS, ...ORBIT_LANE.walls, ...RIGHT_FUNNEL.walls],
  bumperStyle: 'apple',
  special: { kind: 'apple', tree: [0, 1, 2], everyHits: 8, x0: 165, x1: 225, fromY: 345, toY: 640 },
  spinners: [{ id: 'lane', x: 405, y: 236, angle: 0, width: 38 }],
  saucers: [{ id: 'tree', x: 112, y: 172, r: 17, kick: pt(6.5, 2.5) }],
  movers: [{ id: 'middle', path: [pt(265, 382), pt(385, 382)], periodMs: 4200, w: 46, h: 24 }],
  ramps: [
    ramp(
      'right-ramp',
      RIGHT_MOUTH,
      RIGHT_SHOT,
      MOUTH_WIDTH,
      [pt(478, 385), pt(482, 345), pt(445, 336), pt(320, 342), pt(200, 342), pt(100, 348), pt(50, 395), pt(38, 490), pt(48, 575)],
      LEFT_INLANE.at,
      LEFT_INLANE.velocity,
    ),
  ],
};

/**
 * Confetti: a party of small balloon bumpers, a spinner lane, two small moving targets and one
 * short ramp up to the top lanes; the balloon is tied low on the left with a clear column above.
 *
 * Floor plan:
 * - top lanes: left funnel (rollover 0 at 200, 210) with the spinner `funnel` in its throat
 *   (200, 236), right funnel (rollover 1 at 405, 210)
 * - a bank of three across the middle, x 222-334, y 231-241, under the funnels' meeting point
 * - balloon (reserved): column x 36-100, y 180-560, balloon at about (66, 530); the left
 *   deflector moves down below it (y 575-645)
 * - bumpers: five small balloons r 20 in x 150-420, y 265-370
 * - movers `left-mover` x 150-250 and `right-mover` x 305-375, both at y 420
 * - `right-ramp`: mouth x 433-493, y 429-451; a short rail up the right side drops the ball into
 *   the right funnel (462, 140)
 */
const CONFETTI: Layout = {
  bumpers: [bumper(170, 295, 20), bumper(255, 285, 20), bumper(340, 295, 20), bumper(212, 352, 20), bumper(298, 352, 20)],
  slingshots: SLINGSHOTS,
  targetBanks: [row(240, 236, 38, 0, 3)],
  rollovers: [LEFT_FUNNEL.rollover, RIGHT_FUNNEL.rollover],
  walls: [
    ...LEFT_DEFLECTOR.map((l) => ({ ...l, a: pt(l.a.x, l.a.y + 290), b: pt(l.b.x, l.b.y + 290) })),
    ...RIGHT_DEFLECTOR,
    ...LEFT_FUNNEL.walls,
    ...RIGHT_FUNNEL.walls,
  ],
  bumperStyle: 'balloon',
  special: { kind: 'balloon', at: pt(68, 528), r: 17, topY: 200, release: pt(4, -1.5) },
  spinners: [{ id: 'funnel', x: 200, y: 236, angle: 0, width: 38 }],
  movers: [
    { id: 'left-mover', path: [pt(150, 420), pt(250, 420)], periodMs: 3600, w: 36, h: 20 },
    { id: 'right-mover', path: [pt(305, 420), pt(375, 420)], periodMs: 3000, w: 36, h: 20 },
  ],
  ramps: [
    ramp(
      'right-ramp',
      RIGHT_MOUTH,
      RIGHT_SHOT,
      MOUTH_WIDTH,
      [pt(480, 385), pt(494, 320), pt(496, 250), pt(484, 190)],
      RIGHT_FUNNEL_DROP.at,
      RIGHT_FUNNEL_DROP.velocity,
    ),
  ],
};

/**
 * Crystal: gems everywhere. Two ramps whose rails cross over the top of the table, a saucer
 * between two small banks, three gem bumpers, and the prism's spot near the top centre-left.
 *
 * Floor plan:
 * - top lanes: orbit lane x 20-80 (rollover 0), right funnel x 294-515 (rollover 1)
 * - prism (reserved): x 120-250, y 120-200
 * - `left-ramp`: left mouth; the rail climbs the left side and runs up across the table to drop
 *   the ball into the right funnel (462, 140)
 * - `right-ramp`: right mouth; the rail climbs the right side and runs across, under the other
 *   rail, to drop the ball into the orbit lane (54, 170)
 * - bumpers: (185, 315), (370, 315) r 25, (278, 285) r 20
 * - banks: left x 127-239 and right x 316-428, y 387-421; saucer `gem-saucer` (278, 405) between,
 *   kicking back up the middle (1.5, -6)
 */
const CRYSTAL: Layout = {
  bumpers: [bumper(185, 315, 25), bumper(370, 315, 25), bumper(278, 285, 20)],
  slingshots: SLINGSHOTS,
  targetBanks: [row(145, 392, 38, 12, 3), mirrorRow(row(145, 392, 38, 12, 3))],
  rollovers: [ORBIT_LANE.rollover, RIGHT_FUNNEL.rollover],
  walls: [...DEFLECTORS, ...ORBIT_LANE.walls, ...RIGHT_FUNNEL.walls],
  bumperStyle: 'gem',
  special: { kind: 'prism', at: pt(185, 160), r: 18 },
  saucers: [{ id: 'gem-saucer', x: 278, y: 405, r: 17, kick: pt(1.5, -6) }],
  ramps: [
    ramp(
      'left-ramp',
      LEFT_MOUTH,
      LEFT_SHOT,
      MOUTH_WIDTH,
      [pt(80, 380), pt(90, 320), pt(130, 272), pt(220, 240), pt(330, 218), pt(410, 190)],
      RIGHT_FUNNEL_DROP.at,
      RIGHT_FUNNEL_DROP.velocity,
    ),
    ramp(
      'right-ramp',
      RIGHT_MOUTH,
      RIGHT_SHOT,
      MOUTH_WIDTH,
      [pt(475, 380), pt(465, 320), pt(425, 272), pt(335, 240), pt(225, 220), pt(130, 212), pt(80, 196)],
      ORBIT_DROP.at,
      ORBIT_DROP.velocity,
    ),
  ],
};

/**
 * Gale: speed. A funnel of rails points straight at the door; its flared top also catches a
 * plunger ball. A long loop ramp runs right round the funnel, and two spinners turn in the wind.
 *
 * Floor plan:
 * - funnel: rails (215, 420)-(253, 185) and (390, 420)-(348, 185), flared at the top from
 *   (140, 122) and (500, 140) into a neck x 272-328 at y 178; rollover 1 at (300, 196) just
 *   under the neck, spinner `funnel` at (300, 270)
 * - orbit lane x 20-80 (rollover 0) with the spinner `orbit` at (45, 255)
 * - wind (reserved): the open mid-table either side of the funnel, x 130-205 and 405-495,
 *   y 290-430
 * - `loop-ramp`: the left mouth; the rail climbs the left side, loops over the funnel's top
 *   (y 130-170), comes down the right wall (x 500-540) and into the right inlane
 * - bumpers: (165, 255) r 22, (425, 265) r 22
 * - right bank: three targets x 434-502, y 447-525
 */
const GALE: Layout = (() => {
  const rail = (x1: number, y1: number, x2: number, y2: number): Line => ({ a: pt(x1, y1), b: pt(x2, y2), width: 8 });
  return {
    bumpers: [bumper(165, 255, 22), bumper(425, 265, 22)],
    slingshots: SLINGSHOTS,
    targetBanks: [row(452, 452, 16, 34, 3)],
    rollovers: [ORBIT_LANE.rollover, pt(300, 196)],
    walls: [
      ...DEFLECTORS,
      ...ORBIT_LANE.walls,
      // The funnel's rails, their tops tucked under the flares (no ledge where they meet).
      rail(215, 420, 252.6, 185),
      rail(390, 420, 347.7, 185),
      // The flares: a steep lip, then a gentle slope down into the neck (56 px clear).
      ...polyline([pt(140, 122), pt(150, 150), pt(268, 178)], 8),
      ...polyline([pt(500, 140), pt(332, 178)], 8),
    ],
    bumperStyle: 'cloud',
    special: { kind: 'wind', maxY: 620, streaks: [{ x: 130, y: 290, w: 75, h: 140 }, { x: 405, y: 290, w: 90, h: 140 }] },
    spinners: [
      { id: 'funnel', x: 300, y: 270, angle: 0, width: 50 },
      { id: 'orbit', x: 45, y: 255, angle: 0, width: 38 },
    ],
    ramps: [
      ramp(
        'loop-ramp',
        LEFT_MOUTH,
        LEFT_SHOT,
        MOUTH_WIDTH,
        [pt(80, 380), pt(84, 300), pt(110, 230), pt(165, 175), pt(230, 142), pt(300, 134), pt(370, 142), pt(430, 175), pt(480, 235), pt(512, 310), pt(522, 410), pt(516, 520), pt(494, 592)],
        RIGHT_INLANE.at,
        RIGHT_INLANE.velocity,
      ),
    ],
  };
})();

/**
 * Nova: the finale, busy and demanding. Two short ramps up the sides to the top, a saucer, a
 * spinner and a moving target around the star magnet's circle; the final star appears under the
 * door, reached through the open upper left.
 *
 * Floor plan:
 * - top lanes: orbit lane (rollover 0), right funnel (rollover 1) with the spinner `lane` in its
 *   throat (405, 236); the upper left (x 110-290) stays open up to the door and the star
 * - bank: three targets x 112-228, y 160-205, under the open upper left
 * - star magnet (reserved): circle at (300, 290), r 70
 * - `left-ramp`: left mouth; rail up the left side, dropping the ball into the orbit lane (54, 170)
 * - `right-ramp`: right mouth; rail up the right side into the right funnel (462, 140)
 * - saucer `star-saucer` (140, 320); mover `orbit-mover` along y 385, x 320-380
 * - bumpers: (190, 258) r 22, (445, 300) r 24
 */
const NOVA: Layout = {
  bumpers: [bumper(190, 258, 22), bumper(445, 300, 24)],
  slingshots: SLINGSHOTS,
  targetBanks: [row(130, 168, 40, 14, 3)],
  rollovers: [ORBIT_LANE.rollover, RIGHT_FUNNEL.rollover],
  walls: [...DEFLECTORS, ...ORBIT_LANE.walls, ...RIGHT_FUNNEL.walls],
  bumperStyle: 'star',
  special: { kind: 'magnet', at: pt(300, 290), r: 70, orbit: 40 },
  saucers: [{ id: 'star-saucer', x: 140, y: 320, r: 17, kick: pt(5, -2) }],
  spinners: [{ id: 'lane', x: 405, y: 236, angle: 0, width: 38 }],
  movers: [{ id: 'orbit-mover', path: [pt(320, 385), pt(380, 385)], periodMs: 3400, w: 40, h: 22 }],
  ramps: [
    ramp('left-ramp', LEFT_MOUTH, LEFT_SHOT, MOUTH_WIDTH, [pt(80, 380), pt(78, 300), pt(74, 230)], ORBIT_DROP.at, ORBIT_DROP.velocity),
    ramp('right-ramp', RIGHT_MOUTH, RIGHT_SHOT, MOUTH_WIDTH, [pt(480, 385), pt(494, 320), pt(496, 250), pt(484, 190)], RIGHT_FUNNEL_DROP.at, RIGHT_FUNNEL_DROP.velocity),
  ],
};

export const LAYOUTS: readonly Layout[] = [BUTTERCUP, CIDER, CONFETTI, CRYSTAL, GALE, NOVA];

/**
 * The zone each table keeps empty at table level for its pony special (issue 3b), indexed like
 * LAYOUTS: nothing a lower-layer ball touches (walls, bumpers, targets, sensors, toys) lies in it.
 */
export const SPECIAL_ZONES: readonly { kind: string; rects: Zone[]; circles: Circle[] }[] = [
  { kind: 'butterflies', rects: [{ x: 140, y: 350, w: 300, h: 85 }], circles: [] },
  { kind: 'apple', rects: [{ x: 150, y: 365, w: 90, h: 275 }], circles: [] },
  { kind: 'balloon', rects: [{ x: 36, y: 180, w: 64, h: 380 }], circles: [] },
  { kind: 'prism', rects: [{ x: 120, y: 120, w: 130, h: 80 }], circles: [] },
  { kind: 'wind', rects: [{ x: 130, y: 290, w: 75, h: 140 }, { x: 405, y: 290, w: 90, h: 140 }], circles: [] },
  { kind: 'magnet', rects: [], circles: [{ x: 300, y: 290, r: 70 }] },
];

if (LAYOUTS.length !== LEVELS.length) throw new Error('One layout per level');
if (SPECIAL_ZONES.length !== LEVELS.length) throw new Error('One special zone per level');
