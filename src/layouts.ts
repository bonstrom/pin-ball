/** Per-level table layouts, indexed like LEVELS. */
import { TABLE } from './config';
import { LEVELS } from './levels';
import { mirror, pt, type Layout, type Point } from './table';

const { left, centerX } = TABLE;

/** The original Neon Pinball layout. A placeholder for every level until the pony layouts exist. */
export const CLASSIC: Layout = (() => {
  const leftSling: [Point, Point, Point] = [pt(114, 655), pt(114, 727), pt(160, 752)];
  const angle = Math.atan2(16, 42);
  return {
    bumpers: [pt(205, 255), pt(350, 255), pt(centerX, 345)].map((p) => ({ ...p, r: 28 })),
    slingshots: [leftSling, leftSling.map(mirror) as [Point, Point, Point]],
    // Slanted row, so a ball can't rest on top of the targets.
    targetBanks: [[0, 1, 2, 3].map((i) => ({ x: 72 + i * 42, y: 430 + i * 16, w: 36, h: 10, angle }))],
    rollovers: [230.5, 277.5, 324.5].map((x) => pt(x, 142)),
    walls: [
      // Deflector: throws a ball orbiting down the left wall back into play, not into the outlane.
      { a: pt(left, 285), b: pt(58, 332), width: 8 },
      { a: pt(58, 332), b: pt(left, 352), width: 8 },
      // Rollover lane dividers.
      ...[207, 254, 301, 348].map((x) => ({ a: pt(x, 118), b: pt(x, 165), width: 8 })),
    ],
  };
})();

export const LAYOUTS: readonly Layout[] = LEVELS.map(() => CLASSIC);
