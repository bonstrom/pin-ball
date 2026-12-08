/**
 * Ramps and rails (issue 1a): the second layer. A ball crossing a ramp mouth fast enough leaves
 * the table (`ball.layer = 'upper'`), rides a raised rail over everything beneath it and drops
 * back onto the table at the rail's exit. The rules for the mouth are in `src/ramp-geometry.ts`.
 *
 * Per ramp (built in `onBuildLevel` from `Layout.ramps`):
 * - two lower-layer walls in a V behind the mouth: a weak shot bounces off them and rolls back;
 * - an entry sensor across the mouth (category TABLE, so only lower-layer balls touch it);
 * - two rail walls along the path (category RAIL, one compound body each: only upper-layer balls
 *   touch them);
 * - an exit sensor at the end of the path (category SENSOR_UPPER).
 *
 * Every ball rides on its own: two balls can share a rail, and a ball on a rail is unaffected by
 * the other balls draining.
 */
import Matter from 'matter-js';
import { PHYSICS } from './config';
import type { Feature } from './features';
import { LAYOUTS } from './layouts';
import { LEVELS } from './levels';
import { entryRule, measure, nearest, offsetSides, unit, type Measured } from './ramp-geometry';
import { CATEGORY, type Point, type RampSpec } from './table';
import type { Ball, World } from './world';

const { Bodies, Body } = Matter;

/** Collision mask of a ball on a rail: rails and upper sensors only. */
export const UPPER_MASK = CATEGORY.RAIL | CATEGORY.SENSOR_UPPER;

export const RAIL = {
  /** Distance from the rail's centre line to the middle of each rail wall. */
  halfWidth: PHYSICS.ballRadius + 7,
  wallWidth: 4,
  /** Length of the funnel at the start of the rail, from the mouth's width to the rail's. */
  funnel: 90,
  /** How far behind the mouth the V of lower-layer walls closes. */
  mouthDepth: 52,
  /** Speed along the rail the ball settles to (px per 1/60 s), and the least it ever has. */
  cruise: 10,
  minSpeed: 5,
  /** Share of the gap to `cruise` closed per physics substep (8 per frame). */
  settle: 0.03,
  /** Share of the sideways offset from the centre line removed per frame. */
  centring: 0.3,
  /** A ball that has not moved on along the rail for this long is moved to the exit. */
  stallMs: 2000,
  /**
   * Where two rails cross, each one's walls are left out within this distance of the other's
   * centre line (issue 2a), so a ball riding one passes through the other.
   */
  crossingGap: PHYSICS.ballRadius + 15,
} as const;

/** A ramp of the current table, with its measured centre line. */
export interface Ramp {
  spec: RampSpec;
  path: Measured;
  /** Left and right rail wall lines (see `offsetSides`). */
  rails: [Point[], Point[]];
  /** The V of lower-layer walls behind the mouth: [a, apex, b]. */
  mouth: [Point, Point, Point];
}

/** A ball riding a rail. */
interface Ride {
  ramp: Ramp;
  /** Current segment of the path (searched near here, so a rail that crosses itself is fine). */
  seg: number;
  /** Furthest distance along the path so far, and when it was reached (`world.time`). */
  best: number;
  bestAt: number;
  /** The ball's lower-layer collision mask when it went up. */
  mask: number;
  /** The level target was already reached when it went up. */
  doorWasOpen: boolean;
}

const tables = new WeakMap<World, Ramp[]>();
const rides = new WeakMap<Ball, Ride>();
const geometry = new WeakMap<RampSpec, Ramp>();

/** The ramps of the world's current table (empty when it has none). */
export function rampsOf(world: World): readonly Ramp[] {
  return tables.get(world) ?? [];
}

/** The ramp a ball is riding, or null on the lower layer. */
export function rampOf(ball: Ball): Ramp | null {
  return ball.layer === 'upper' ? (rides.get(ball)?.ramp ?? null) : null;
}

/** The measured shape of a ramp (cached per spec). */
export function rampGeometry(spec: RampSpec): Ramp {
  let ramp = geometry.get(spec);
  if (ramp) return ramp;
  const path = measure(spec.path);
  const { a, b } = spec.entry;
  const mouthHalf = Math.hypot(b.x - a.x, b.y - a.y) / 2;
  // The rail starts as wide as the mouth (plus the ball) and narrows to its own width as a funnel.
  const wide = mouthHalf + PHYSICS.ballRadius + 2;
  const rails = offsetSides(spec.path, (i) => {
    const k = Math.min(1, path.cum[i]! / RAIL.funnel);
    return wide + (RAIL.halfWidth - wide) * k * (2 - k);
  });
  const d = unit(spec.entry.direction);
  const apex = { x: (a.x + b.x) / 2 + d.x * RAIL.mouthDepth, y: (a.y + b.y) / 2 + d.y * RAIL.mouthDepth };
  ramp = { spec, path, rails, mouth: [a, apex, b] };
  geometry.set(spec, ramp);
  return ramp;
}

/** A static rectangle from a to b with rounded ends (like the table's walls). */
function segment(a: Point, b: Point, width: number, options: Matter.IChamferableBodyDefinition): Matter.Body {
  return Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y) + width, width, {
    isStatic: true,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    chamfer: { radius: width / 2 - 0.5 },
    ...options,
  });
}

/**
 * One rail wall as a single compound body, so the broadphase sees one body, not dozens. Where
 * another ramp's rail crosses it (issue 2a), the wall is left open: every rail wall is in
 * `RAIL`, so a ball riding the other rail would otherwise hit it. The ride keeps the ball on
 * its own centre line, and the drawing still shows both rails whole.
 */
function railWall(points: Point[], id: string, others: readonly Measured[]): Matter.Body {
  const filter = { category: CATEGORY.RAIL, mask: 0xffffffff, group: 0 };
  const open = (a: Point, b: Point) =>
    others.some((path) => nearest(path, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }).dist < RAIL.crossingGap);
  const parts = points
    .slice(1)
    .flatMap((b, i) => (open(points[i]!, b) ? [] : [segment(points[i]!, b, RAIL.wallWidth, { label: `rail:${id}`, collisionFilter: filter })]));
  return Body.create({ parts, isStatic: true, label: `rail:${id}`, collisionFilter: filter });
}

function buildRamps(world: World): void {
  const ramps = (LAYOUTS[world.game.level]!.ramps ?? []).map(rampGeometry);
  tables.set(world, ramps);
  for (const ramp of ramps) {
    const { id, entry, exit } = ramp.spec;
    const [a, apex, b] = ramp.mouth;
    world.addBody(segment(a, apex, 8, { label: 'wall' }));
    world.addBody(segment(b, apex, 8, { label: 'wall' }));
    world.addBody(
      Bodies.rectangle((entry.a.x + entry.b.x) / 2, (entry.a.y + entry.b.y) / 2, Math.hypot(entry.b.x - entry.a.x, entry.b.y - entry.a.y), 10, {
        isStatic: true,
        isSensor: true,
        angle: Math.atan2(entry.b.y - entry.a.y, entry.b.x - entry.a.x),
        label: `ramp-entry:${id}`,
      }),
    );
    const others = ramps.filter((r) => r !== ramp).map((r) => r.path);
    for (const side of ramp.rails) world.addBody(railWall(side, id, others));
    world.addBody(
      Bodies.circle(exit.at.x, exit.at.y, 12, {
        isStatic: true,
        isSensor: true,
        label: `ramp-exit:${id}`,
        collisionFilter: { category: CATEGORY.SENSOR_UPPER, mask: 0xffffffff, group: 0 },
      }),
    );
  }
}

const idOf = (body: Matter.Body) => body.label.slice(body.label.indexOf(':') + 1);

/** Lifts `ball` onto `ramp`'s rail. */
function goUp(world: World, ball: Ball, ramp: Ramp): void {
  const start = nearest(ramp.path, ball.body.position, 0, 1);
  rides.set(ball, {
    ramp,
    seg: start.seg,
    best: start.s,
    bestAt: world.time,
    mask: ball.body.collisionFilter.mask!,
    doorWasOpen: world.game.doorOpen,
  });
  ball.layer = 'upper';
  ball.body.collisionFilter.mask = UPPER_MASK;
  world.emit('rampEnter');
}

/** Puts a ball riding a rail back on the table at the exit: the ramp is made. */
function comeDown(world: World, ball: Ball, ride: Ride): void {
  const { id, exit } = ride.ramp.spec;
  rides.delete(ball);
  ball.layer = 'lower';
  let mask = ride.mask;
  // The door opened while the ball was up there: the world unblocked it for every ball but this
  // one (its mask had no DOOR bit to clear), so do it now.
  if (!ride.doorWasOpen && world.game.doorOpen && !LEVELS[world.game.level]!.final) mask &= ~CATEGORY.DOOR;
  ball.body.collisionFilter.mask = mask;
  Body.setPosition(ball.body, exit.at);
  Body.setVelocity(ball.body, exit.velocity);
  world.score('ramp');
  world.shot('ramp', id, ball);
  world.emit('ramp');
  world.flash(`ramp:${id}`, 800);
}

/** Moves a ball along its rail for one substep: no gravity, a gentle push along the path, centred. */
function ride(world: World, ball: Ball, ride: Ride): void {
  const { body } = ball;
  const { gravity } = world.engine;
  body.force.x -= body.mass * gravity.x * gravity.scale;
  body.force.y -= body.mass * gravity.y * gravity.scale;

  const { path } = ride.ramp;
  const near = nearest(path, body.position, ride.seg - 1, ride.seg + 2);
  ride.seg = near.seg;
  if (near.s > ride.best + 0.5) {
    ride.best = near.s;
    ride.bestAt = world.time;
  }
  if (near.s >= path.length - 1 || world.time - ride.bestAt > RAIL.stallMs) {
    comeDown(world, ball, ride);
    return;
  }
  const v = body.velocity;
  const T = near.tangent;
  let along = v.x * T.x + v.y * T.y;
  along += (RAIL.cruise - along) * RAIL.settle;
  along = Math.max(RAIL.minSpeed, along);
  const off = { x: body.position.x - near.point.x, y: body.position.y - near.point.y };
  Body.setVelocity(body, {
    x: T.x * along - off.x * RAIL.centring,
    y: T.y * along - off.y * RAIL.centring,
  });
}

export const ramps: Feature = {
  onBuildLevel: buildRamps,
  onSubstep(world) {
    for (const ball of world.balls) {
      const r = rides.get(ball);
      if (!r) continue;
      if (ball.layer !== 'upper' || ball.state === 'parked') {
        rides.delete(ball);
        continue;
      }
      if (ball.state === 'live') ride(world, ball, r);
    }
  },
  onStep(world) {
    // The world closes the plunger gate behind every ball once a frame (adding GATE to its mask):
    // keep a riding ball's mask exactly the upper one.
    for (const ball of world.balls) if (ball.layer === 'upper' && rides.has(ball)) ball.body.collisionFilter.mask = UPPER_MASK;
  },
  hits: {
    'ramp-entry': (world, mover, other) => {
      const ball = world.ballOf(mover);
      // The magic sparkle (a bullet) never goes up a ramp.
      if (!ball || ball.layer !== 'lower' || ball.state !== 'live') return;
      const ramp = rampsOf(world).find((r) => r.spec.id === idOf(other));
      if (ramp && entryRule(ramp.spec, mover.position, mover.velocity) === 'up') goUp(world, ball, ramp);
    },
    'ramp-exit': (world, mover, other) => {
      const ball = world.ballOf(mover);
      const r = ball && rides.get(ball);
      if (ball && r && r.ramp.spec.id === idOf(other)) comeDown(world, ball, r);
    },
  },
};

/** Dev setting `?ramp=1`: the first ball is put just below the first ramp's mouth, heading in fast. */
export function serveAtRamp(world: World): void {
  const ramp = rampsOf(world)[0];
  const ball = world.balls[0];
  if (!ramp || !ball) return;
  const { a, b, direction } = ramp.spec.entry;
  const d = unit(direction);
  const speed = ramp.spec.minSpeed + 5;
  Body.setPosition(ball.body, { x: (a.x + b.x) / 2 - d.x * 60, y: (a.y + b.y) / 2 - d.y * 60 });
  Body.setVelocity(ball.body, { x: d.x * speed, y: d.y * speed });
  // A dev serve skips the plunger.
  if (world.game.status === 'ready') world.game.status = 'playing';
}
