/**
 * Performance budget, skipped unless PERF=1 (`npm run perf:check`). Not part of `npm test`: a
 * timing check fails at random on a busy machine, and agents run `npm test` side by side.
 *
 * 1. Canvas calls of one ordinary frame per level, on a stub canvas: total calls, gradients made
 *    and non-zero `shadowBlur` sets (each one is a blurred shape). Fails when a level goes over
 *    its budget below plus 25 %. When an issue adds drawing on purpose, the merger raises the
 *    budget here (and says so).
 * 2. Physics: 600 `world.step` calls on the busiest level take under 2 ms per step on average.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import type { TouchView } from './touch';
import { NO_CONTROLS, World, type Controls } from './world';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const ON = Boolean(env.PERF);

interface Count {
  calls: number;
  gradients: number;
  shadowBlurs: number;
}

/**
 * Recorded budgets (one frame, door closed, ball on the plunger, touch buttons shown), per level 1-6.
 * Recorded 2026-12-08 for issue 0b; re-recorded for issue 2a, which gave every table ramps and
 * toys. The rails and walls are in the cached static layer; what grew is the per-frame toys (a
 * spinner blade, a saucer ring, a mover, each with its glow) and the ramp-mouth arrows: Confetti
 * (one spinner, two movers) and Gale (two spinners) most. Cider's and Crystal's went down.
 * Re-recorded for issue 3b, which gave each table its pony special: 26-56 more calls per steady
 * frame (the butterflies, apple pips, balloon, prism, wind streaks and magnet star, all stamped
 * from pre-rendered sprites), and no new gradient or blur. While a special is active the frame is
 * busier still, most on Crystal (the lit prism's beams and glints, about 1100 calls) and Nova (a
 * magnet pass, about 1190): that is not measured here.
 */
const BUDGET: Count[] = [
  { calls: 803, gradients: 19, shadowBlurs: 18 }, // L1 Buttercup (+ saucer, butterflies)
  { calls: 892, gradients: 21, shadowBlurs: 23 }, // L2 Cider (+ right ramp, apple pips)
  { calls: 1105, gradients: 23, shadowBlurs: 25 }, // L3 Confetti (+ spinner, two movers, ramp, balloon)
  { calls: 876, gradients: 22, shadowBlurs: 22 }, // L4 Crystal (+ saucer, two ramps, prism)
  { calls: 771, gradients: 18, shadowBlurs: 23 }, // L5 Gale (+ two spinners, loop ramp, wind streaks)
  { calls: 1010, gradients: 19, shadowBlurs: 22 }, // L6 Nova (+ saucer, spinner, mover, two ramps, magnet star)
];
const SLACK = 1.25;

const count: Count = { calls: 0, gradients: 0, shadowBlurs: 0 };

/** A 2D context that accepts any call and counts calls, gradients and shadowBlur sets. */
function countingContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  return new Proxy(store, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : (..._args: unknown[]) => {
            count.calls++;
            if (prop === 'createLinearGradient' || prop === 'createRadialGradient') count.gradients++;
            return gradient;
          },
    set: (target, prop, value) => {
      if (prop === 'shadowBlur' && value !== 0) count.shadowBlurs++;
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const stubCanvas = () => ({ width: 0, height: 0, style: {}, getContext: () => countingContext() });

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.window = { innerWidth: 412, innerHeight: 915, devicePixelRatio: 3, addEventListener: () => undefined };
  g.document = { createElement: () => stubCanvas() };
  g.Path2D = class {
    moveTo() {}
    lineTo() {}
    arc() {}
    closePath() {}
  };
});

const touch: TouchView = { enabled: true, isDown: () => false };

/** Canvas calls of one steady frame on `level` (0-based), in light or dark `mode` (issue 4a). */
async function frameCount(level: number, mode: 'light' | 'dark' = 'light'): Promise<Count> {
  const { createRenderer } = await import('./render');
  const draw = createRenderer(stubCanvas() as unknown as HTMLCanvasElement);
  const world = new World();
  world.jumpToLevel(level);
  // The first frame also draws the cached backdrop; measure a later one.
  for (let i = 0; i < 3; i++) {
    world.step(NO_CONTROLS);
    draw(world, touch, mode);
  }
  world.step(NO_CONTROLS);
  Object.assign(count, { calls: 0, gradients: 0, shadowBlurs: 0 });
  draw(world, touch, mode);
  return { ...count };
}

describe.skipIf(!ON)('performance budget', () => {
  it('draws each level within its canvas-call budget', async () => {
    const rows: string[] = [];
    const over: string[] = [];
    for (let level = 0; level < LEVELS.length; level++) {
      const got = await frameCount(level);
      const budget = BUDGET[level]!;
      rows.push(`  { calls: ${got.calls}, gradients: ${got.gradients}, shadowBlurs: ${got.shadowBlurs} }, // L${level + 1} ${LEVELS[level]!.pony}`);
      for (const key of ['calls', 'gradients', 'shadowBlurs'] as const) {
        if (got[key] > budget[key] * SLACK) over.push(`L${level + 1} ${key}: ${got[key]} > ${budget[key]} + 25 %`);
      }
    }
    console.log(`Canvas calls per frame:\n${rows.join('\n')}`);
    expect(over).toEqual([]);
  });

  it('draws the dark mode with no more calls, gradients or blurs than the light one (issue 4a)', async () => {
    // Dark mode only changes colours: the night look is baked into the cached backdrop, so a
    // frame costs the same. (The moon icon takes a few calls less than the sun.)
    for (let level = 0; level < LEVELS.length; level++) {
      const light = await frameCount(level, 'light');
      const dark = await frameCount(level, 'dark');
      expect(dark.calls, `L${level + 1} calls`).toBeLessThanOrEqual(light.calls);
      expect(dark.gradients, `L${level + 1} gradients`).toBe(light.gradients);
      expect(dark.shadowBlurs, `L${level + 1} blurs`).toBe(light.shadowBlurs);
    }
  });

  it('steps the physics of the busiest level in under 2 ms on average', () => {
    // Busiest = the most bodies in the engine.
    let busiest = 0;
    let most = 0;
    for (let level = 0; level < LEVELS.length; level++) {
      const w = new World();
      w.jumpToLevel(level);
      const bodies = w.engine.world.bodies.length;
      if (bodies > most) [busiest, most] = [level, bodies];
    }
    const world = new World();
    world.jumpToLevel(busiest);
    // Launch the ball, then flip now and then so it keeps moving.
    const controls = (i: number): Controls => ({
      ...NO_CONTROLS,
      down: i < 50,
      left: i > 120 && i % 40 < 8,
      right: i > 120 && (i + 20) % 40 < 8,
    });
    for (let i = 0; i < 60; i++) world.step(controls(i)); // warm-up (JIT)
    const t0 = performance.now();
    for (let i = 0; i < 600; i++) {
      world.step(controls(i + 60));
      world.game.ballsLeft = 3;
    }
    const perStep = (performance.now() - t0) / 600;
    console.log(`Physics: L${busiest + 1} ${LEVELS[busiest]!.pony} (${most} bodies): ${perStep.toFixed(3)} ms per step`);
    expect(perStep).toBeLessThan(2);
  });
});
