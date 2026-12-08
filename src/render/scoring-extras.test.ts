/** Issue 1d: the scoring extras draw in every state, the dev setting shows the count-up, the new sounds are valid. */
import { beforeAll, describe, expect, it } from 'vitest';
import { BALL_BONUS, TABLE } from '../config';
import { applyDevSettings } from '../dev';
import { scoringExtras } from '../scoring-extras';
import { SOUNDS } from '../sound';
import { NO_CONTROLS, World, type GameEvent } from '../world';
import { DRAW_HOOKS } from './index';
import { scoringExtrasDrawing } from './scoring-extras';

/** Canvas calls, by method name. */
const calls = new Map<string, number>();

function stubContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  const gradient = { addColorStop: () => undefined };
  return new Proxy(store, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : (..._args: unknown[]) => {
            calls.set(String(prop), (calls.get(String(prop)) ?? 0) + 1);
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
  const { createRenderer } = await import('../render');
  return createRenderer(stubCanvas() as unknown as HTMLCanvasElement);
}

/** Steps and draws `frames` frames; returns how many rounded rectangles (banners, cards) were drawn. */
function draw(render: (world: World) => void, world: World, frames = 3): number {
  calls.clear();
  for (let i = 0; i < frames; i++) {
    world.step(NO_CONTROLS);
    render(world);
  }
  return calls.get('roundRect') ?? 0;
}

describe('scoring extras drawing', () => {
  it('is registered on underBall, overBall and cards', () => {
    expect(DRAW_HOOKS.underBall).toContain(scoringExtrasDrawing.underBall);
    expect(DRAW_HOOKS.overBall).toContain(scoringExtrasDrawing.overBall);
    expect(DRAW_HOOKS.cards).toContain(scoringExtrasDrawing.cards);
  });

  it('draws the lit lane, the banners, the count-up card and the door bonus', async () => {
    const render = await renderer();
    const world = new World();
    expect(scoringExtras(world).skill.lane).toBe(0);
    const plain = draw(render, world);

    const ball = world.balls[0]!;
    world.game.status = 'playing';
    world.shot('rollover', '0', ball);
    expect(scoringExtras(world).banner?.text).toBe('SKILL SHOT!');
    expect(draw(render, world)).toBeGreaterThan(plain);

    world.shot('bank', '0', ball);
    world.shot('ramp', 'left', ball);
    expect(scoringExtras(world).banner?.text).toBe('COMBO ×2');
    expect(draw(render, world)).toBeGreaterThan(plain);

    world.shot('bumper', '0', ball);
    world.endBall(ball, 'drain');
    expect(scoringExtras(world).count).not.toBeNull();
    expect(draw(render, world)).toBeGreaterThan(plain);
    // The card goes when the serve comes.
    world.skipHold();
    draw(render, world, 2);
    expect(scoringExtras(world).count).toBeNull();

    world.forceDoorOpen();
    world.shot('bumper', '0', world.balls[0]!);
    world.endBall(world.balls[0]!, 'door');
    expect(scoringExtras(world).banner?.text).toBe('BALL BONUS +10');
    expect(world.transition).not.toBeNull();
    draw(render, world);
  });
});

describe('dev setting ?bonus=N', () => {
  it('shows the count-up for N points without scoring them, then hides it', () => {
    const world = new World();
    applyDevSettings(world, '?bonus=4200');
    const count = scoringExtras(world).count!;
    expect(count.total).toBe(4200);
    expect(world.game.score).toBe(0);
    for (let i = 0; i <= BALL_BONUS.holdMs / (1000 / 60) + 1; i++) world.step(NO_CONTROLS);
    expect(scoringExtras(world).count).toBeNull();
    expect(world.ball.position.x).toBeGreaterThan(TABLE.laneWallX);
  });
});

describe('scoring extras sounds', () => {
  it.each(['skillShot', 'combo2', 'combo3', 'combo4', 'combo5', 'bonusTick', 'bonusDone'] as GameEvent[])('%s has notes', (event) => {
    const notes = SOUNDS[event];
    expect(notes.length).toBeGreaterThan(0);
    for (const [from, to, at, duration, , volume] of notes) {
      expect(Math.min(from, to)).toBeGreaterThan(20);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(duration).toBeGreaterThan(0.02);
      expect(volume).toBeGreaterThan(0);
      expect(volume).toBeLessThanOrEqual(1);
    }
  });

  it('the combo chime rises with the step', () => {
    const pitch = (e: GameEvent) => SOUNDS[e][0]![0];
    expect(pitch('combo2')).toBeLessThan(pitch('combo3'));
    expect(pitch('combo3')).toBeLessThan(pitch('combo4'));
    expect(pitch('combo4')).toBeLessThan(pitch('combo5'));
  });
});
