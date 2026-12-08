/**
 * Table toys (issue 1b): spinners, saucer holes and moving targets, built from a layout's
 * `spinners`, `saucers` and `movers` (see `src/table.ts`). A feature: registered in
 * `src/features/index.ts`; drawn by `src/render/toys.ts`.
 *
 * Shots: `shot('spinner', id)` per half-turn, `shot('spinnerStart', id)` once when a resting
 * spinner starts, `shot('saucer', id)` on a capture, `shot('mover', id)` on a scoring hit. Each
 * passes the ball that did it, or null for the magic sparkle.
 *
 * This feature also drives `src/capture.ts` (`holdCaptures` in `onSubstep`) for every hold in the
 * world, the saucer's and any other feature's.
 */
import Matter from 'matter-js';
import { capture, clearCaptures, holdCaptures } from './capture';
import { PHYSICS } from './config';
import type { Feature } from './features';
import { LAYOUTS } from './layouts';
import type { Source } from './scoring';
import type { MoverSpec, Point, SaucerSpec, SpinnerSpec } from './table';
import type { Ball, World } from './world';

const { Bodies, Body } = Matter;

// Matter 0.20 accepts `updateVelocity`, which @types/matter-js does not declare yet (as in flippers.ts).
const move = Body.setPosition as (body: Matter.Body, position: Matter.Vector, updateVelocity: boolean) => void;

export const SPINNER = {
  /** Half-turns per px/frame of the ball's speed as it crosses. */
  halfTurnsPerSpeed: 1.2,
  /** At most 12 turns in one spin. */
  maxHalfTurns: 24,
  /** Slowing down, in half-turns per s². A full 24 half-turn spin lasts about 1.3 s. */
  decel: 30,
  /** The sensor plate's thickness. */
  thickness: 6,
  /** A ball crossing again within this long does not add to the spin (it is still in the sensor). */
  cooldownMs: 150,
} as const;

export const SAUCER = {
  /** Only a ball slower than this (px per 1/60 s) as it enters is caught; a faster one rolls over. */
  maxSpeed: 14,
  holdMs: 900,
  /** A ball just kicked out is not caught again for this long. */
  immuneMs: 700,
} as const;

export const MOVER = {
  /** After a scoring hit the target scores nothing for this long. */
  immuneMs: 300,
  /** Lit after a hit. */
  flashMs: 300,
} as const;

export interface SpinnerToy {
  spec: SpinnerSpec;
  body: Matter.Body;
  /** Half-turns turned since the table was built (the plate's angle is `pos × π`). */
  pos: number;
  /** Where the current spin stops (half-turns). */
  goal: number;
  /** Half-turns per second; 0 at rest. */
  omega: number;
  /** Half-turns already scored. */
  scored: number;
  /** Who made the current spin, for the per-half-turn shots. */
  by: { ball: Ball | null; source: Source };
  /** Mover body id -> time until which a new crossing is ignored. */
  cooldowns: Map<number, number>;
}

export interface SaucerToy {
  spec: SaucerSpec;
  body: Matter.Body;
  /** The ball being held, or null. */
  held: Ball | null;
  /** Ball -> time until which it is not caught (just kicked out). */
  immune: WeakMap<Ball, number>;
}

export interface MoverToy {
  spec: MoverSpec;
  body: Matter.Body;
  /** No score until this time. */
  immuneUntil: number;
}

export interface Toys {
  spinners: SpinnerToy[];
  saucers: SaucerToy[];
  movers: MoverToy[];
}

const state = new WeakMap<World, Toys>();
const EMPTY: Toys = { spinners: [], saucers: [], movers: [] };

/** The toys of the world's current table (for drawing and tests). */
export function toysOf(world: World): Toys {
  return state.get(world) ?? EMPTY;
}

/** How many half-turns a ball crossing at `speed` (px per 1/60 s) adds: proportional, at least 1, capped at 12 turns. */
export function halfTurnsFor(speed: number): number {
  return Math.max(1, Math.min(SPINNER.maxHalfTurns, Math.round(speed * SPINNER.halfTurnsPerSpeed)));
}

/** A held ball in this saucer, if it still is one. */
export function holding(world: World, saucer: SaucerToy): Ball | null {
  const ball = saucer.held;
  return ball && ball.state === 'captured' && world.balls.includes(ball) ? ball : null;
}

/**
 * Where a moving target is at `timeMs`: back and forth along its path once per `periodMs`, easing
 * in and out at the ends (so it never jerks a ball).
 */
export function moverPosition(spec: MoverSpec, timeMs: number): Point {
  const u = (1 - Math.cos((2 * Math.PI * timeMs) / spec.periodMs)) / 2;
  const lengths = spec.path.slice(1).map((b, i) => Math.hypot(b.x - spec.path[i]!.x, b.y - spec.path[i]!.y));
  let d = u * lengths.reduce((a, b) => a + b, 0);
  for (const [i, len] of lengths.entries()) {
    const a = spec.path[i]!;
    const b = spec.path[i + 1]!;
    if (d <= len || i === lengths.length - 1) {
      const k = len > 0 ? Math.min(1, d / len) : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    d -= len;
  }
  return { ...spec.path[0]! };
}

/** A ball or bullet; the ball is null for a bullet, or for a ball on the upper layer (it skips the toys). */
function who(world: World, mover: Matter.Body): { ball: Ball | null; source: Source; skip: boolean } {
  if (mover.label !== 'ball') return { ball: null, source: 'bullet', skip: false };
  const ball = world.ballOf(mover);
  return { ball: ball ?? null, source: 'ball', skip: !ball || ball.layer !== 'lower' || ball.state !== 'live' };
}

function build(world: World): void {
  clearCaptures(world);
  const layout = LAYOUTS[world.game.level]!;
  const toys: Toys = {
    spinners: (layout.spinners ?? []).map((spec) => ({
      spec,
      body: Bodies.rectangle(spec.x, spec.y, spec.width, SPINNER.thickness, {
        isStatic: true,
        isSensor: true,
        angle: spec.angle,
        label: `spinner:${spec.id}`,
      }),
      pos: 0,
      goal: 0,
      omega: 0,
      scored: 0,
      by: { ball: null, source: 'ball' },
      cooldowns: new Map(),
    })),
    saucers: (layout.saucers ?? []).map((spec) => ({
      spec,
      // The sensor catches the ball once its centre is inside the hole's rim.
      body: Bodies.circle(spec.x, spec.y, Math.max(3, spec.r - PHYSICS.ballRadius), {
        isStatic: true,
        isSensor: true,
        label: `saucer:${spec.id}`,
      }),
      held: null,
      immune: new WeakMap(),
    })),
    movers: (layout.movers ?? []).map((spec) => {
      const at = moverPosition(spec, world.time);
      return {
        spec,
        body: Bodies.rectangle(at.x, at.y, spec.w, spec.h, {
          isStatic: true,
          chamfer: { radius: Math.min(spec.w, spec.h) / 2 - 1 },
          label: `mover:${spec.id}`,
        }),
        immuneUntil: 0,
      };
    }),
  };
  for (const t of [...toys.spinners, ...toys.saucers, ...toys.movers]) world.addBody(t.body);
  state.set(world, toys);
}

function hitSpinner(world: World, mover: Matter.Body, other: Matter.Body): void {
  const toy = toysOf(world).spinners.find((s) => s.body === other);
  const { ball, source, skip } = who(world, mover);
  if (!toy || skip) return;
  if ((toy.cooldowns.get(mover.id) ?? 0) > world.time) return;
  toy.cooldowns.set(mover.id, world.time + SPINNER.cooldownMs);
  const resting = toy.omega === 0;
  const remaining = Math.min(SPINNER.maxHalfTurns, toy.goal - toy.pos + halfTurnsFor(Body.getSpeed(mover)));
  toy.goal = toy.pos + remaining;
  // Constant slowing down that stops exactly at the goal.
  toy.omega = Math.sqrt(2 * SPINNER.decel * remaining);
  toy.by = { ball, source };
  if (resting) world.shot('spinnerStart', toy.spec.id, ball);
}

function hitSaucer(world: World, mover: Matter.Body, other: Matter.Body): void {
  const toy = toysOf(world).saucers.find((s) => s.body === other);
  const { ball, skip } = who(world, mover);
  // The sparkle passes over; so does a ball arriving at a saucer that already holds one.
  if (!toy || skip || !ball || holding(world, toy)) return;
  if ((toy.immune.get(ball) ?? 0) > world.time) return;
  if (Body.getSpeed(mover) >= SAUCER.maxSpeed) return;
  const { x, y, kick } = toy.spec;
  const caught = capture(world, ball, { x, y }, SAUCER.holdMs, (b) => {
    Body.setVelocity(b.body, kick);
    toy.immune.set(b, world.time + SAUCER.immuneMs);
    if (toy.held === b) toy.held = null;
  });
  if (!caught) return;
  toy.held = ball;
  world.score('saucer');
  world.emit('saucer');
  world.flash(other.label, SAUCER.holdMs);
  world.shot('saucer', toy.spec.id, ball);
}

function hitMover(world: World, mover: Matter.Body, other: Matter.Body): void {
  const toy = toysOf(world).movers.find((m) => m.body === other);
  const { ball, source, skip } = who(world, mover);
  if (!toy || skip || world.time < toy.immuneUntil) return;
  toy.immuneUntil = world.time + MOVER.immuneMs;
  world.score('mover', source);
  world.emit('mover');
  world.flash(other.label, MOVER.flashMs);
  world.shot('mover', toy.spec.id, ball);
}

/** Moves the targets to where they are at the end of this substep; holds captured balls. */
function substep(world: World, subMs: number): void {
  for (const m of toysOf(world).movers) move(m.body, moverPosition(m.spec, world.time + subMs), true);
  holdCaptures(world);
}

/** Turns the spinners and scores each half-turn as it passes. */
function step(world: World, dtMs: number): void {
  const dt = dtMs / 1000;
  for (const s of toysOf(world).spinners) {
    if (s.omega > 0) {
      s.pos += s.omega * dt;
      s.omega -= SPINNER.decel * dt;
      if (s.omega <= 0 || s.pos >= s.goal) {
        s.pos = s.goal;
        s.omega = 0;
      }
    }
    while (s.scored < Math.floor(s.pos + 1e-9)) {
      s.scored += 1;
      const ball = s.by.ball && world.balls.includes(s.by.ball) ? s.by.ball : null;
      world.score('spinner', s.by.source);
      world.emit('spinner');
      world.shot('spinner', s.spec.id, ball);
    }
  }
}

export const toys: Feature = {
  onBuildLevel: build,
  onSubstep: substep,
  onStep: step,
  hits: { spinner: hitSpinner, saucer: hitSaucer, mover: hitMover },
};
