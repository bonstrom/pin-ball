/**
 * Issue 4a: light mode must draw exactly as before the dark mode existed. Every canvas call and
 * every property set of a few frames (backdrop, glass, sprites and the frame itself) is recorded on
 * a stub canvas, with a fixed clock and seeded random numbers, and its hash compared with a
 * snapshot taken on the commit before issue 4a (`77ccd11`). A change of the light look shows up
 * here as a changed hash. The sun / moon icon, new in issue 4a, is left out of the frames.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { togglePause, win } from './game-state';
import { FINAL_LEVEL, LEVELS } from './levels';
import type { TouchView } from './touch';
import { NO_CONTROLS, World } from './world';

let log: string[] = [];

const show = (v: unknown): string => {
  if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
  if (typeof v === 'string' || typeof v === 'boolean' || v === undefined || v === null) return String(v);
  if (Array.isArray(v)) return `[${v.map(show).join(',')}]`;
  return (v as { __kind?: string }).__kind ?? typeof v;
};

/** A 2D context that records every call and property set into `log`. */
function recordingContext(name: string): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const gradient = (kind: string, args: unknown[]) => ({
    __kind: `${kind}(${args.map(show).join(',')})`,
    addColorStop: (k: number, color: string) => log.push(`${name}.stop ${show(k)} ${color}`),
  });
  return new Proxy(store, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : (...args: unknown[]) => {
            log.push(`${name}.${String(prop)}(${args.map(show).join(',')})`);
            return gradient(String(prop), args);
          },
    set: (target, prop, value) => {
      log.push(`${name}.${String(prop)}=${show(value)}`);
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

let canvases = 0;
const recordingCanvas = () => {
  const name = `c${canvases++}`;
  const ctx = recordingContext(name);
  return { __kind: name, width: 0, height: 0, style: {}, getContext: () => ctx };
};

let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
let clock = 100000;

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.window = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 3, addEventListener: () => undefined };
  g.document = { createElement: () => recordingCanvas() };
  g.Path2D = class {
    __kind = 'Path2D';
    moveTo() {}
    lineTo() {}
    arc() {}
    closePath() {}
  };
  vi.spyOn(Math, 'random').mockImplementation(random);
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});

afterAll(() => {
  vi.restoreAllMocks();
});

/** cyrb53: a 53-bit string hash (no Node types needed: the build type-checks the tests too). */
function hash53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

const touch: TouchView = { enabled: true, isDown: () => false };

/** The hash of everything drawn by a fresh renderer over `frames` frames of `setup`'s world. */
async function hashOf(setup: (world: World) => void, frames = 3): Promise<string> {
  const { createRenderer } = await import('./render');
  const { DRAW_HOOKS } = await import('./render/index');
  const { colorModeDrawing } = await import('./render/color-mode');
  seed = 1;
  clock = 100000;
  canvases = 0;
  log = [];
  // Everything but the sun / moon icon, the one thing issue 4a adds to the light look.
  const hooks = { ...DRAW_HOOKS, hud: DRAW_HOOKS.hud.filter((hook) => hook !== colorModeDrawing.hud) };
  const draw = createRenderer(recordingCanvas() as unknown as HTMLCanvasElement, hooks);
  const world = new World(50000);
  setup(world);
  for (let i = 0; i < frames; i++) {
    clock += 1000 / 60;
    if (world.game.status !== 'paused') world.step(NO_CONTROLS);
    draw(world, touch);
  }
  const hash = hash53(log.join('\n'));
  return `${log.length} calls, ${hash}`;
}

describe('light mode draws exactly as before issue 4a', () => {
  it.each(LEVELS.map((l, i) => [i, l.pony]))('level %i (%s) at rest, and with the door open', async (level) => {
    const l = level as number;
    expect(await hashOf((w) => w.jumpToLevel(l))).toMatchSnapshot();
    expect(
      await hashOf((w) => {
        w.jumpToLevel(l);
        w.forceDoorOpen();
        w.flash('bumper:0', 300);
      }),
    ).toMatchSnapshot();
  });

  it('the cards: start, pause, game over, transition, win', async () => {
    const { board } = await import('./score-board');
    board.showTitle();
    expect(await hashOf(() => undefined)).toMatchSnapshot();
    board.phase = 'idle';
    expect(await hashOf((w) => togglePause(w.game))).toMatchSnapshot();
    expect(await hashOf((w) => (w.game.status = 'gameOver'), 20)).toMatchSnapshot();
    expect(await hashOf((w) => (w.transition = { toLevel: 1, untilMs: w.time + 1e6 }))).toMatchSnapshot();
    expect(
      await hashOf((w) => {
        w.jumpToLevel(FINAL_LEVEL);
        w.forceDoorOpen();
        w.game.status = 'playing';
        win(w.game, 2700);
      }, 40),
    ).toMatchSnapshot();
    board.phase = 'idle';
  });
});
