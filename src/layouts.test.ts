/** Headless checks that every pony table is playable. */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { FLIPPER, PHYSICS, TABLE } from './config';
import { LAYOUTS, SPECIAL_ZONES } from './layouts';
import { unit } from './ramp-geometry';
import { RAIL, rampGeometry } from './ramps';
import { POPUP_SLOT } from './render/hooks';
import { LEVELS } from './levels';
import { CATEGORY, DOOR } from './table';
import { moverPosition, toysOf } from './toys';
import { NO_CONTROLS, World, type Controls } from './world';

const { Body, Query } = Matter;
const FPS = 60;

function run(world: World, frames: number, controls: Partial<Controls> = {}, until?: () => boolean): boolean {
  for (let i = 0; i < frames; i++) {
    world.step({ ...NO_CONTROLS, ...controls });
    if (until?.()) return true;
  }
  return false;
}

function place(world: World, x: number, y: number, vx = 0, vy = 0): void {
  Body.setPosition(world.ball, { x, y });
  Body.setVelocity(world.ball, { x: vx, y: vy });
}

function levelWorld(level: number): World {
  const world = new World();
  world.jumpToLevel(level);
  world.game.status = 'playing';
  return world;
}

/** True if a ball centred at (x, y) would overlap something solid. */
function blocked(world: World, x: number, y: number): boolean {
  const solid = world.engine.world.bodies.filter((b) => b !== world.ball && !b.isSensor);
  for (let a = 0; a < 8; a++) {
    const r = PHYSICS.ballRadius + 2;
    if (Query.point(solid, { x: x + r * Math.cos((a * Math.PI) / 4), y: y + r * Math.sin((a * Math.PI) / 4) }).length)
      return true;
  }
  return Query.point(solid, { x, y }).length > 0;
}

/** Every flipper shot we try: ball dropped onto a flipper at x, flipped after `delay` frames. */
function* flipperShots() {
  for (const side of ['left', 'right'] as const)
    for (let offset = 15; offset <= 75; offset += 10)
      for (let delay = 0; delay <= 24; delay += 2) {
        const x = side === 'left' ? 160 + offset : 395 - offset;
        yield { side, x, delay };
      }
}

/** Where each raised flipper's tip is (a ball launched from just above it). */
const FLIPPER_TIPS = (['left', 'right'] as const).map((side) => {
  const up = (FLIPPER.activeAngle * Math.PI) / 180;
  const pivotX = side === 'left' ? FLIPPER.leftPivotX : FLIPPER.rightPivotX;
  const dx = FLIPPER.length * Math.cos(up) * (side === 'left' ? 1 : -1);
  return { side, x: pivotX + dx, y: FLIPPER.pivotY - FLIPPER.length * Math.sin(up) };
});
/** About the fastest a flipper sends the ball (measured: 27-28 px per frame off the tip). */
const FULL_SPEED = 26;
/** The categories a lower-layer ball collides with. */
const LOWER_MASK = CATEGORY.TABLE | CATEGORY.BULLET | CATEGORY.PADDLE | CATEGORY.GATE | CATEGORY.DOOR;

describe.each(LEVELS.map((l, i) => [i, l.pony] as const))('level %i (%s) table', (level) => {
  it('has a layout per level with a bumper style', () => {
    expect(LAYOUTS[level]).toBeDefined();
    expect(levelWorld(level).table.bumperStyle).toBe(LAYOUTS[level]!.bumperStyle);
  });

  it('keeps the area under the door clear', () => {
    const world = levelWorld(level);
    for (let x = 255; x <= 345; x += 15)
      for (let y = DOOR.y + 25; y <= 105; y += 10) expect(blocked(world, x, y), `${x},${y}`).toBe(false);
  });

  it('a full-power launch reaches the playfield', () => {
    const world = levelWorld(level);
    world.game.status = 'ready';
    run(world, 30);
    run(world, 60, { down: true });
    const reached = run(world, 3 * FPS, {}, () => world.ball.position.x < TABLE.laneWallX - 100);
    expect(reached).toBe(true);
  });

  it('no plunger launch goes straight through the open door', () => {
    for (let pull = 2; pull <= 60; pull += 2) {
      const world = levelWorld(level);
      world.game.status = 'ready';
      world.forceDoorOpen();
      run(world, 30);
      run(world, pull, { down: true });
      run(world, 4 * FPS);
      expect(world.transition, `pull ${pull}`).toBeNull();
      expect(world.game.status, `pull ${pull}`).not.toBe('won');
    }
  }, 60000);

  it('a ball dropped anywhere on the playfield never comes to rest above the flippers', () => {
    const probe = levelWorld(level);
    for (let x = 45; x <= 515; x += 50)
      for (let y = 70; y <= 620; y += 55) {
        if (blocked(probe, x, y) || y < 240 - Math.sqrt(Math.max(0, 1 - ((x - 300) / 260) ** 2)) * 200) continue;
        const world = levelWorld(level);
        place(world, x, y);
        let still = 0;
        const done = run(world, 20 * FPS, {}, () => {
          if (world.game.ballsLeft < 3) return true;
          const v = world.ball.velocity;
          // A ball held by a saucer or carried by Confetti's balloon (1.5 s, issue 3b) is not resting.
          still = Math.hypot(v.x, v.y) < 0.05 && world.balls[0]!.state === 'live' ? still + 1 : 0;
          return still > FPS;
        });
        expect(done && world.game.ballsLeft < 3, `stuck from (${x}, ${y}) at ${JSON.stringify(world.ball.position)}`).toBe(
          true,
        );
      }
  }, 120000);

  it('a flipper shot can reach the open door (or the final star)', () => {
    let hits = 0;
    let tries = 0;
    for (const shot of flipperShots()) {
      const world = levelWorld(level);
      world.forceDoorOpen();
      place(world, shot.x, 740);
      run(world, shot.delay);
      tries++;
      const reached = run(world, 5 * FPS, { [shot.side]: true }, () => world.transition !== null || world.game.status === 'won');
      if (reached) hits++;
    }
    console.log(`level ${level + 1} (${LEVELS[level]!.pony}): ${hits}/${tries} flipper shots reach the door`);
    expect(hits).toBeGreaterThan(0);
  }, 120000);

  it('every ramp mouth can be hit from a flipper tip at full speed', () => {
    for (const ramp of LAYOUTS[level]!.ramps ?? []) {
      const angles: string[] = [];
      for (const tip of FLIPPER_TIPS)
        for (let deg = -80; deg <= 80; deg += 2) {
          const world = levelWorld(level);
          const a = (deg * Math.PI) / 180;
          place(world, tip.x, tip.y - 15, Math.sin(a) * FULL_SPEED, -Math.cos(a) * FULL_SPEED);
          if (run(world, 2 * FPS, {}, () => world.balls[0]!.layer === 'upper')) angles.push(`${tip.side} ${deg}°`);
        }
      console.log(`level ${level + 1} ramp ${ramp.id}: entered from ${angles.join(', ')}`);
      expect(angles.length, ramp.id).toBeGreaterThan(0);
    }
  }, 60000);

  it('every ramp mouth is made by some real flipper shot', () => {
    for (const ramp of LAYOUTS[level]!.ramps ?? []) {
      let made = 0;
      let tries = 0;
      for (const shot of flipperShots()) {
        const world = levelWorld(level);
        place(world, shot.x, 740);
        run(world, shot.delay);
        tries++;
        run(world, 3 * FPS, { [shot.side]: true }, () => world.shots.ramp?.[ramp.id] !== undefined);
        if (world.shots.ramp?.[ramp.id]) made++;
      }
      console.log(`level ${level + 1} ramp ${ramp.id}: ${made}/${tries} flipper shots make it`);
      expect(made, ramp.id).toBeGreaterThan(0);
    }
  }, 120000);

  it('every ramp exit point is clear of lower-layer bodies', () => {
    const world = levelWorld(level);
    // What a lower-layer ball collides with: no rails, no sensors.
    const solid = world.engine.world.bodies.filter(
      (b) => !b.isSensor && b !== world.ball && (b.collisionFilter.category! & LOWER_MASK) !== 0,
    );
    for (const ramp of LAYOUTS[level]!.ramps ?? []) {
      const { x, y } = ramp.exit.at;
      const r = PHYSICS.ballRadius + 2;
      for (let a = 0; a < 16; a++) {
        const p = { x: x + r * Math.cos((a * Math.PI) / 8), y: y + r * Math.sin((a * Math.PI) / 8) };
        expect(Query.point(solid, p).map((b) => b.label), `${ramp.id} exit at ${a}`).toEqual([]);
      }
      expect(Query.point(solid, { x, y })).toEqual([]);
    }
  });

  it('a saucer kick lands the ball in open table, not in a drain lane (issue 1b)', () => {
    for (const saucer of LAYOUTS[level]!.saucers ?? []) {
      const world = levelWorld(level);
      const ball = world.balls[0]!;
      place(world, saucer.x, saucer.y - 20, 0, 2);
      expect(run(world, 30, {}, () => ball.state === 'captured'), saucer.id).toBe(true);
      expect(run(world, 120, {}, () => ball.state === 'live'), saucer.id).toBe(true);
      for (let i = 0; i < 45; i++) {
        world.step(NO_CONTROLS);
        const { x, y } = world.ball.position;
        const where = `${saucer.id} frame ${i}: ${x.toFixed(0)},${y.toFixed(0)}`;
        expect(x > TABLE.left && x < TABLE.laneWallX && y > 0 && y < 640, where).toBe(true);
      }
      expect(ball.state, saucer.id).toBe('live');
      expect(Math.hypot(world.ball.position.x - saucer.x, world.ball.position.y - saucer.y), saucer.id).toBeGreaterThan(saucer.r);
    }
  });

  it('moving targets keep 30 px from every wall and solid element along their whole path (issue 1b)', () => {
    const world = levelWorld(level);
    const toys = toysOf(world);
    const own = new Set<Matter.Body>(toys.movers.map((m) => m.body));
    // Rails (issue 1a) are on the upper layer: a moving target never meets them (issue 2a).
    const solid = world.engine.world.bodies.filter(
      (b) => !b.isSensor && b.label !== 'ball' && !own.has(b) && b.collisionFilter.category !== CATEGORY.RAIL,
    );
    const CLEAR = 30;
    for (const { spec } of toys.movers) {
      for (let t = 0; t < spec.periodMs; t += spec.periodMs / 60) {
        const c = moverPosition(spec, t);
        for (let dx = -spec.w / 2 - CLEAR; dx <= spec.w / 2 + CLEAR; dx += 3)
          for (let dy = -spec.h / 2 - CLEAR; dy <= spec.h / 2 + CLEAR; dy += 3) {
            // Points within CLEAR of the target's outline (a rectangle grown by CLEAR, corners rounded).
            const ox = Math.max(0, Math.abs(dx) - spec.w / 2);
            const oy = Math.max(0, Math.abs(dy) - spec.h / 2);
            if (Math.hypot(ox, oy) > CLEAR) continue;
            const p = { x: c.x + dx, y: c.y + dy };
            const hit = Query.point(solid, p);
            expect(hit.length, `${spec.id} at ${c.x.toFixed(0)},${c.y.toFixed(0)}: ${hit[0]?.label} at ${p.x},${p.y}`).toBe(0);
          }
      }
    }
  });

  it('every bumper, slingshot, target and rollover scores when the ball hits it', () => {
    const { table } = levelWorld(level);
    const cases: { label: string; x: number; y: number; vx: number; vy: number }[] = [];
    for (const b of table.bumpers) cases.push({ label: b.body.label, x: b.x, y: b.y - b.r - 14, vx: 0, vy: 4 });
    for (const s of table.slingshots) {
      const [top, , tip] = s.corners;
      const m = { x: (top.x + tip.x) / 2, y: (top.y + tip.y) / 2 };
      cases.push({ label: s.body.label, x: m.x + s.normal.x * 18, y: m.y + s.normal.y * 18, vx: -s.normal.x * 6, vy: -s.normal.y * 6 });
    }
    for (const t of table.targets) {
      // Come in from above the target's face.
      const n = { x: Math.sin(t.angle), y: -Math.cos(t.angle) };
      cases.push({ label: t.body.label, x: t.x + n.x * 20, y: t.y + n.y * 20, vx: -n.x * 4, vy: -n.y * 4 });
    }
    for (const r of table.rollovers) cases.push({ label: r.body.label, x: r.x, y: r.y - 14, vx: 0, vy: 3 });
    for (const c of cases) {
      const world = levelWorld(level);
      place(world, c.x, c.y, c.vx, c.vy);
      run(world, 12);
      expect(world.game.score, c.label).toBeGreaterThan(0);
      expect(world.flashes.has(c.label), c.label).toBe(true);
    }
  });
});

/** True if the box [x0, x1] × [y0, y1] overlaps `rect` by more than half a pixel. */
function overlaps(rect: { x: number; y: number; w: number; h: number }, x0: number, y0: number, x1: number, y1: number): boolean {
  return x1 > rect.x + 0.5 && x0 < rect.x + rect.w - 0.5 && y1 > rect.y + 0.5 && y0 < rect.y + rect.h - 0.5;
}

/** In an outlane: outside an inlane guide, below its top. */
const inOutlane = (x: number, y: number) => y > 670 && (x < 56 || (x > 2 * TABLE.centerX - 56 && x < TABLE.laneWallX));

describe.each(LEVELS.map((l, i) => [i, l.pony] as const))('level %i (%s) layout rules (issue 2a)', (level) => {
  const layout = LAYOUTS[level]!;

  it('has at least one ramp and gives every ramp, spinner, saucer and mover a unique id', () => {
    expect(layout.ramps?.length ?? 0).toBeGreaterThan(0);
    for (const list of [layout.ramps, layout.spinners, layout.saucers, layout.movers]) {
      const ids = (list ?? []).map((spec) => spec.id);
      for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('keeps everything the player aims at out from under the popup slot', () => {
    const world = levelWorld(level);
    const aimed = /^(bumper|target|rollover|spinner|saucer|ramp-entry):/;
    const targets = world.engine.world.bodies.filter((b) => aimed.test(b.label));
    for (let x = POPUP_SLOT.x + 1; x < POPUP_SLOT.x + POPUP_SLOT.w; x += 2)
      for (let y = POPUP_SLOT.y + 1; y < POPUP_SLOT.y + POPUP_SLOT.h; y += 2)
        expect(Query.point(targets, { x, y }).map((b) => b.label), `${x},${y}`).toEqual([]);
    for (const spec of layout.movers ?? [])
      for (let t = 0; t < spec.periodMs; t += spec.periodMs / 60) {
        const c = moverPosition(spec, t);
        expect(overlaps(POPUP_SLOT, c.x - spec.w / 2, c.y - spec.h / 2, c.x + spec.w / 2, c.y + spec.h / 2), spec.id).toBe(false);
      }
    for (const spec of layout.ramps ?? []) {
      const [a, apex, b] = rampGeometry(spec).mouth;
      for (const p of [a, apex, b]) expect(overlaps(POPUP_SLOT, p.x, p.y, p.x, p.y), `${spec.id} mouth`).toBe(false);
    }
  });

  it("keeps its pony special's zone empty at table level (issue 3b)", () => {
    const world = levelWorld(level);
    const toys = toysOf(world);
    const movers = new Set<Matter.Body>(toys.movers.map((m) => m.body));
    // Everything a lower-layer ball can touch, sensors included; rails and upper sensors are above it.
    const lower = world.engine.world.bodies.filter(
      (b) => b !== world.ball && !movers.has(b) && (b.collisionFilter.category! & (CATEGORY.RAIL | CATEGORY.SENSOR_UPPER)) === 0,
    );
    const zone = SPECIAL_ZONES[level]!;
    const inside = (x: number, y: number) =>
      zone.rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) ||
      zone.circles.some((c) => Math.hypot(x - c.x, y - c.y) <= c.r);
    const sweeps = toys.movers.flatMap(({ spec }) =>
      Array.from({ length: 30 }, (_, i) => ({ spec, at: moverPosition(spec, (spec.periodMs * i) / 30) })),
    );
    for (let x = 0; x <= TABLE.width; x += 4)
      for (let y = 0; y <= TABLE.height; y += 4) {
        if (!inside(x, y)) continue;
        expect(Query.point(lower, { x, y }).map((b) => b.label), `${zone.kind} at ${x},${y}`).toEqual([]);
        for (const { spec, at } of sweeps)
          expect(Math.abs(x - at.x) > spec.w / 2 || Math.abs(y - at.y) > spec.h / 2, `${zone.kind} at ${x},${y}: ${spec.id}`).toBe(true);
      }
  });

  it('no ramp exit or saucer kick feeds an outlane', () => {
    const watch = (world: World, what: string) => {
      for (let i = 0; i < 150; i++) {
        world.step(NO_CONTROLS);
        if (world.game.ballsLeft < 3) return;
        const { x, y } = world.ball.position;
        expect(inOutlane(x, y), `${what}, frame ${i}: ${x.toFixed(0)},${y.toFixed(0)}`).toBe(false);
      }
    };
    for (const spec of layout.ramps ?? []) {
      const world = levelWorld(level);
      place(world, spec.exit.at.x, spec.exit.at.y, spec.exit.velocity.x, spec.exit.velocity.y);
      watch(world, `${spec.id} exit`);
    }
    for (const saucer of layout.saucers ?? []) {
      const world = levelWorld(level);
      const ball = world.balls[0]!;
      place(world, saucer.x, saucer.y - 20, 0, 2);
      expect(run(world, 30, {}, () => ball.state === 'captured'), saucer.id).toBe(true);
      expect(run(world, 120, {}, () => ball.state === 'live'), saucer.id).toBe(true);
      watch(world, `${saucer.id} kick`);
    }
  });

  it('every ramp is ridden end to end without stalling, crossings included', () => {
    for (const spec of layout.ramps ?? []) {
      const world = levelWorld(level);
      const ball = world.balls[0]!;
      const d = unit(spec.entry.direction);
      place(world, (spec.entry.a.x + spec.entry.b.x) / 2 - d.x * 30, (spec.entry.a.y + spec.entry.b.y) / 2 - d.y * 30, d.x * 20, d.y * 20);
      expect(run(world, 20, {}, () => ball.layer === 'upper'), spec.id).toBe(true);
      let slowest = Infinity;
      const made = run(world, 4 * FPS, {}, () => {
        if (ball.layer === 'upper') slowest = Math.min(slowest, Math.hypot(world.ball.velocity.x, world.ball.velocity.y));
        return world.shots.ramp?.[spec.id] === 1;
      });
      expect(made, spec.id).toBe(true);
      // The ride eases to RAIL.cruise and never drops below RAIL.minSpeed unless something blocks it.
      expect(slowest, spec.id).toBeGreaterThan(RAIL.minSpeed - 1);
    }
  });

  it('keeps rails off the flippers, the door and the HUD', () => {
    for (const spec of layout.ramps ?? [])
      for (const side of rampGeometry(spec).rails)
        for (const p of side) {
          const where = `${spec.id} rail at ${p.x.toFixed(0)},${p.y.toFixed(0)}`;
          // The HUD is above y 0, the castle and the door at the top of the dome.
          expect(p.y, where).toBeGreaterThan(40);
          expect(p.x > 240 && p.x < 360 && p.y < 110, where).toBe(false);
          // The flippers, their guides and the slingshots are below y 650.
          expect(p.y, where).toBeLessThan(650);
        }
  });
});
