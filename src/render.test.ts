/** Smoke test: the renderer draws every level and screen without throwing (on a stub canvas). */
import { beforeAll, describe, expect, it } from 'vitest';
import { CHARGE_THRESHOLD, PERF, TABLE } from './config';
import { win } from './game-state';
import { FINAL_LEVEL, LEVELS } from './levels';
import type { TouchView } from './touch';
import { NO_CONTROLS, World } from './world';

let calls = 0;

/** A 2D context that accepts any call and remembers assigned properties. */
function stubContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  return new Proxy(store, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : (..._args: unknown[]) => {
            calls++;
            return gradient;
          },
    set: (target, prop, value) => {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const stubCanvas = () => ({ width: 0, height: 0, style: {}, getContext: () => stubContext() });

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.window = { innerWidth: 600, innerHeight: 970, devicePixelRatio: 1, addEventListener: () => undefined };
  g.document = { createElement: () => stubCanvas() };
  g.Path2D = class {
    moveTo() {}
    lineTo() {}
    arc() {}
    closePath() {}
  };
});

async function renderer() {
  const { createRenderer } = await import('./render');
  return createRenderer(stubCanvas() as unknown as HTMLCanvasElement);
}

type Draw = (world: World, touch?: TouchView) => void;

function draws(draw: Draw, world: World, frames = 3, touch?: TouchView) {
  calls = 0;
  for (let i = 0; i < frames; i++) {
    world.step(NO_CONTROLS);
    draw(world, touch);
  }
  expect(calls).toBeGreaterThan(100);
}

describe('canvas size', () => {
  it('caps the pixel ratio: devicePixelRatio 3 draws at PERF.maxPixelRatio', async () => {
    const w = (globalThis as unknown as { window: { devicePixelRatio: number } }).window;
    w.devicePixelRatio = 3;
    try {
      const { createRenderer } = await import('./render');
      const canvas = stubCanvas();
      createRenderer(canvas as unknown as HTMLCanvasElement);
      // The stub window is exactly one table wide and tall, so the CSS scale is 1.
      expect(PERF.maxPixelRatio).toBeLessThan(3);
      expect(canvas.width).toBe(Math.round(TABLE.width * PERF.maxPixelRatio));
      expect(canvas.height).toBe(Math.round((TABLE.height + TABLE.hudHeight) * PERF.maxPixelRatio));
      expect(canvas.style).toEqual({ width: `${TABLE.width}px`, height: `${TABLE.height + TABLE.hudHeight}px` });
    } finally {
      w.devicePixelRatio = 1;
    }
  });
});

describe('renderer', () => {
  it.each(LEVELS.map((l, i) => [i, l.pony]))('draws level %i (%s), closed and open', async (level) => {
    const draw = await renderer();
    const world = new World();
    world.jumpToLevel(level as number);
    draws(draw, world);
    world.forceDoorOpen();
    draws(draw, world);
  });

  it('draws the transition, pause, game over and victory screens', async () => {
    const draw = await renderer();
    const world = new World();
    world.forceDoorOpen();
    world.transition = { toLevel: 1, untilMs: world.time + 1e6 };
    draws(draw, world);
    world.transition = null;
    world.game.status = 'paused';
    draws(draw, world);
    world.game.status = 'gameOver';
    draws(draw, world);

    const final = new World();
    final.jumpToLevel(FINAL_LEVEL);
    final.forceDoorOpen();
    final.game.status = 'playing';
    win(final.game);
    draws(draw, final);
  });

  it('draws aiming and bullets in flight', async () => {
    const draw = await renderer();
    const world = new World();
    world.game.status = 'playing';
    world.charge.value = CHARGE_THRESHOLD;
    world.step({ ...NO_CONTROLS, space: true, spacePressed: true });
    draws(draw, world);
    world.step(NO_CONTROLS);
    expect(world.bullets).toHaveLength(1);
    draws(draw, world, 10);
  });

  it('draws the touch controls and the shot hint', async () => {
    const draw = await renderer();
    const touch: TouchView = { enabled: true, isDown: (zone) => zone === 'left' };
    const world = new World();
    draws(draw, world, 3, touch);
    world.game.status = 'playing';
    world.charge.value = CHARGE_THRESHOLD;
    draws(draw, world, 3, touch);
    world.step({ ...NO_CONTROLS, space: true, spacePressed: true });
    expect(world.aim.active).toBe(true);
    draw(world, touch);
    world.game.status = 'gameOver';
    draws(draw, world, 3, touch);
  });
});
