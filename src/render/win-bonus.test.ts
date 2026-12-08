/** Issue 3c: the win card's count-up draws at the start, in the middle and at the end, with 0 and 3 spare balls. */
import { beforeAll, describe, expect, it } from 'vitest';
import { applyDevSettings } from '../dev';
import { win } from '../game-state';
import { FINAL_LEVEL } from '../levels';
import { WIN_COUNT, winCount } from '../win-count';
import { World } from '../world';
import { DRAW_HOOKS } from './index';
import { winBonusDrawing } from './win-bonus';

const calls = new Map<string, number>();
const texts: string[] = [];

function stubContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  return new Proxy(store, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : (...args: unknown[]) => {
            calls.set(String(prop), (calls.get(String(prop)) ?? 0) + 1);
            if (prop === 'fillText' || prop === 'strokeText') texts.push(String(args[0]));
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

const input = { takePress: () => false };

describe('win bonus drawing', () => {
  it('is registered on the cards hook', () => {
    expect(DRAW_HOOKS.cards).toContain(winBonusDrawing.cards);
  });

  it.each([0, 3])('draws at the start, middle and end with %i spare balls, then not at all once released', async (spares) => {
    const { createRenderer } = await import('../render');
    const render = createRenderer(stubCanvas() as unknown as HTMLCanvasElement);
    const world = new World();
    world.game.level = FINAL_LEVEL;
    world.game.status = 'playing';
    winCount.phase = 'off';
    world.game.ballsLeft = spares + 1;
    win(world.game, 480);
    const at = (ms: number) => {
      winCount.update(world.game, input, [], 1000 + ms);
      calls.clear();
      texts.length = 0;
      render(world);
      return [...texts];
    };
    const start = at(0);
    expect(start).toContain('YOU WIN!');
    expect(start).toContain('+0');
    const mid = at(WIN_COUNT.delayMs + WIN_COUNT.countMs / 2);
    expect(mid.some((t) => /^\+[1-9]/.test(t))).toBe(true);
    const end = at(WIN_COUNT.delayMs + WIN_COUNT.countMs + 10);
    expect(end).toContain(`+${world.game.winBonus!.total.toLocaleString('en-US')}`);
    expect(end).toContain(`Spare balls × ${spares}`);
    expect(end).toContain('Total score ' + world.game.score.toLocaleString('en-US'));
    // After the card is handed to the board, this drawing stays out of the way.
    const last = at(WIN_COUNT.delayMs + WIN_COUNT.countMs + WIN_COUNT.restMs + 100);
    expect(last).not.toContain('YOU WIN!');
  });

  it('?demo=win shows the card with a sample bonus (2 spare balls), already in the score', () => {
    const world = new World();
    applyDevSettings(world, '?demo=win');
    expect(world.game.status).toBe('won');
    expect(world.game.winBonus).toMatchObject({ ball: 2700, spareBalls: 2 });
    expect(world.game.score).toBe(2700 + 100000);
  });
});
