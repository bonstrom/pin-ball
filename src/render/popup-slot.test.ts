/**
 * Issue 5a: the popup slot shows one banner at a time (the multiball banner first), and the
 * "BALL SAVER" label is hidden while a multiball runs. Drawn on a stub canvas that records text.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { NO_CONTROLS, World } from '../world';

const texts: string[] = [];

/** A 2D context that accepts any call and records the text it fills. */
function recordingContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  return new Proxy(store, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : (...args: unknown[]) => {
            if (prop === 'fillText') texts.push(String(args[0]));
            return gradient;
          },
    set: (target, prop, value) => {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const stubCanvas = () => ({ width: 0, height: 0, style: {}, getContext: () => recordingContext() });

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

/** Draws one frame and returns the texts filled in it. */
async function recorder(): Promise<(world: World) => string[]> {
  const { createRenderer } = await import('../render');
  const draw = createRenderer(stubCanvas() as unknown as HTMLCanvasElement);
  return (world) => {
    texts.length = 0;
    draw(world);
    return [...texts];
  };
}

describe('popup slot: one banner at a time', () => {
  it('afterMultiballBanner: a banner that would meet the multiball banner waits until it is gone', async () => {
    const { afterMultiballBanner, BANNER_MS } = await import('./multiball');
    expect(afterMultiballBanner(1000, 1800, -Infinity)).toBe(1000); // no multiball yet
    expect(afterMultiballBanner(1000, 1800, 1000)).toBe(1000 + BANNER_MS); // same moment
    expect(afterMultiballBanner(1500, 1800, 1000)).toBe(1000 + BANNER_MS); // during it
    expect(afterMultiballBanner(500, 1800, 1000)).toBe(1000 + BANNER_MS); // showing when it starts
    expect(afterMultiballBanner(1000 + BANNER_MS, 1800, 1000)).toBe(1000 + BANNER_MS); // just after
    expect(afterMultiballBanner(100, 800, 1000)).toBe(100); // over before it starts
  });

  it('a skill shot as a multiball starts: MULTIBALL first, then SKILL SHOT!, never both in one frame', async () => {
    const { startMultiball } = await import('../multiball');
    const { scoringExtras } = await import('../scoring-extras');
    const { BANNER_MS } = await import('./multiball');
    const draw = await recorder();
    const world = new World();
    world.game.status = 'playing';
    expect(startMultiball(world)).toBe(true);
    scoringExtras(world).banner = { kind: 'skillShot', text: 'SKILL SHOT!', at: world.time, ms: 1800 };
    let sawMultiball = false;
    let sawSkill = false;
    const frames = Math.ceil(((BANNER_MS + 2000) * 60) / 1000);
    for (let i = 0; i < frames; i++) {
      world.step(NO_CONTROLS);
      const shown = draw(world);
      const mb = shown.includes('MULTIBALL');
      const skill = shown.includes('SKILL SHOT!');
      expect(mb && skill).toBe(false);
      if (mb) expect(sawSkill).toBe(false);
      sawMultiball ||= mb;
      sawSkill ||= skill;
    }
    expect(sawMultiball).toBe(true);
    expect(sawSkill).toBe(true);
  });
});

describe('BALL SAVER label', () => {
  it('shows while the saver runs, and is hidden while a multiball runs', async () => {
    const { startMultiball } = await import('../multiball');
    const draw = await recorder();
    const world = new World();
    world.game.status = 'playing';
    world.ballSaveUntil = world.time + 60_000;
    world.step(NO_CONTROLS);
    expect(draw(world)).toContain('BALL SAVER');
    expect(startMultiball(world)).toBe(true);
    world.step(NO_CONTROLS);
    expect(world.ballSaveActive).toBe(true);
    expect(draw(world)).not.toContain('BALL SAVER');
  });
});
