/** Smoke test: the renderer draws every level and screen without throwing (on a stub canvas). */
import Matter from 'matter-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHARGE_THRESHOLD, PERF, TABLE, TOUCH } from './config';
import { DIFFICULTIES, DIFFICULTY_IDS, infoOf } from './difficulty';
import { setDifficulty, win } from './game-state';
import { FINAL_LEVEL, LEVELS, targetFor } from './levels';
import type { DrawFrame, Rect } from './render/hooks';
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

  it('runs every draw hook with a frame whose kit draws', async () => {
    const { createRenderer } = await import('./render');
    const { collectHooks } = await import('./render/hooks');
    const seen: string[] = [];
    const hook = (name: string) => (c: CanvasRenderingContext2D, frame: DrawFrame) => {
      seen.push(name);
      expect(frame.world).toBe(world);
      expect(frame.theme.text).toBeTruthy();
      expect(frame.lit('nothing')).toBe(0);
      const { kit } = frame;
      kit.glow(c, frame.theme.accent);
      kit.noGlow(c);
      kit.dropShadow(c, 4);
      kit.line(c, { x: 0, y: 0 }, { x: 10, y: 10 }, 2);
      kit.circle(c, 5, 5, 3);
      kit.text(c, 'HI', 10, 10, 12);
      kit.candyPath(c, [{ x: 0, y: 0 }, { x: 20, y: 0 }], 8, frame.theme.accent);
      kit.bar(c, 0, 0, 50, 8, 0.5, [frame.theme.accent]);
      kit.card(c, [['Card', 20, '800', frame.theme.text]], null, frame.now);
      kit.popup(100, 100, '+1', frame.theme.text);
      kit.burst(100, 100, frame.theme.accent, 3, 0.2);
      kit.drawBall(c, frame.world.balls[0]!, { now: frame.now, scale: 1.2, lift: 10 });
    };
    const names = ['backdrop', 'underBall', 'overBall', 'hud', 'cards'] as const;
    const hooks = collectHooks([Object.fromEntries(names.map((n) => [n, hook(n)]))]);
    const draw = createRenderer(stubCanvas() as unknown as HTMLCanvasElement, hooks);
    const world = new World();
    draws(draw, world, 2);
    expect(seen).toEqual(['backdrop', 'hud', 'underBall', 'overBall', 'cards', 'hud', 'underBall', 'overBall', 'cards']);
  });

  it('draws a captured second ball and a held serve', async () => {
    const draw = await renderer();
    const world = new World();
    world.game.status = 'playing';
    world.addBall({ x: 200, y: 400 }).state = 'captured';
    draws(draw, world);
    world.balls[0]!.state = 'parked';
    draws(draw, world);
  });

  it('draws a ball riding a ramp rail, two at once, and the ramp being made', async () => {
    const { serveAtRamp } = await import('./ramps');
    const draw = await renderer();
    const world = new World();
    serveAtRamp(world);
    for (let i = 0; i < 10 && world.balls[0]!.layer === 'lower'; i++) world.step(NO_CONTROLS);
    expect(world.balls[0]!.layer).toBe('upper');
    draws(draw, world, 10);
    world.addBall({ x: 200, y: 400 }).layer = 'upper';
    draws(draw, world, 3);
    world.removeBall(world.balls[1]!);
    for (let i = 0; i < 200 && !world.shots.ramp; i++) {
      world.step(NO_CONTROLS);
      draw(world);
    }
    expect(world.shots.ramp).toEqual({ 'left-ramp': 1 });
    draws(draw, world, 3);
  });

  it.each(LEVELS.map((l, i) => [i, l.pony]))('draws level %i (%s) with a ball riding each of its rails (issue 2a)', async (level) => {
    const { rampsOf } = await import('./ramps');
    const { unit } = await import('./ramp-geometry');
    const draw = await renderer();
    const world = new World();
    world.jumpToLevel(level as number);
    world.game.status = 'playing';
    const ramps = rampsOf(world);
    expect(ramps.length).toBeGreaterThan(0);
    // One ball per ramp, each sent into its mouth fast enough to go up.
    const balls = ramps.map(({ spec }, i) => {
      const d = unit(spec.entry.direction);
      const at = { x: (spec.entry.a.x + spec.entry.b.x) / 2 - d.x * 30, y: (spec.entry.a.y + spec.entry.b.y) / 2 - d.y * 30 };
      const velocity = { x: d.x * 20, y: d.y * 20 };
      if (i > 0) return world.addBall(at, velocity);
      const first = world.balls[0]!;
      Matter.Body.setPosition(first.body, at);
      Matter.Body.setVelocity(first.body, velocity);
      return first;
    });
    for (let i = 0; i < 20 && balls.some((b) => b.layer === 'lower'); i++) world.step(NO_CONTROLS);
    for (const b of balls) expect(b.layer).toBe('upper');
    draws(draw, world, 10);
  });

  it('draws Cider with a ball held in the saucer, a spinning spinner and the moving target (issue 1b)', async () => {
    const Matter = (await import('matter-js')).default;
    const { toysOf } = await import('./toys');
    const draw = await renderer();
    const world = new World();
    world.jumpToLevel(1);
    world.game.status = 'playing';
    const toys = toysOf(world);
    const [spinner] = toys.spinners;
    const [saucer] = toys.saucers;
    expect(spinner && saucer && toys.movers.length).toBeTruthy();
    // Drop the ball into the saucer, and a second one through the spinner.
    Matter.Body.setPosition(world.ball, { x: saucer!.spec.x, y: saucer!.spec.y - 20 });
    Matter.Body.setVelocity(world.ball, { x: 0, y: 2 });
    world.addBall({ x: spinner!.spec.x, y: spinner!.spec.y - 30 }, { x: 0, y: 12 });
    for (let i = 0; i < 12; i++) world.step(NO_CONTROLS);
    expect(world.balls[0]!.state).toBe('captured');
    expect(spinner!.omega).toBeGreaterThan(0);
    draws(draw, world, 5);
    expect(spinner!.omega).toBeGreaterThan(0);
  });

  it('draws a multiball: three balls, the banner, then the ×2 badge alone', async () => {
    const { startMultiball, multiballState } = await import('./multiball');
    const { BANNER_MS, bannerLook } = await import('./render/multiball');
    const draw = await renderer();
    const world = new World();
    world.game.status = 'playing';
    expect(startMultiball(world)).toBe(true);
    draws(draw, world, 3);
    for (let i = 0; i < 90; i++) world.step(NO_CONTROLS);
    expect(world.balls.filter((b) => b.state === 'live')).toHaveLength(3);
    expect(bannerLook(world.time - multiballState(world).startedAt)).not.toBeNull();
    draws(draw, world, 3);
    for (let i = 0; i < 120; i++) world.step(NO_CONTROLS);
    expect(bannerLook(world.time - multiballState(world).startedAt)).toBeNull();
    expect(world.multiballActive).toBe(true);
    draws(draw, world, 3);
    expect(bannerLook(0)?.alpha).toBe(0);
    expect(bannerLook(BANNER_MS / 2)).toEqual({ alpha: 1, scale: 1 });
  });

  it('keeps the reserved HUD slots inside the top bar and apart from each other', async () => {
    const { HUD_SLOTS, POPUP_SLOT } = await import('./render/hooks');
    const slots = Object.entries(HUD_SLOTS);
    for (const [name, r] of slots) {
      expect(r.x, name).toBeGreaterThanOrEqual(0);
      expect(r.y, name).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, name).toBeLessThanOrEqual(TABLE.width);
      expect(r.y + r.h, name).toBeLessThanOrEqual(TABLE.hudHeight);
    }
    const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const [i, [a, ra]] of slots.entries()) for (const [b, rb] of slots.slice(i + 1)) expect(overlap(ra, rb), `${a} / ${b}`).toBe(false);
    // Clear of today's HUD (estimated text extents): level label, score up to 8 digits, best;
    // the door progress text, bar and heart; the balls row; the magic label and bar.
    const taken: Rect[] = [
      { x: 14, y: 8, w: 135, h: 12 },
      { x: 14, y: 32, w: 152, h: 22 },
      { x: 14, y: 56, w: 110, h: 12 },
      { x: 200, y: 6, w: 216, h: 25 },
      { x: 455, y: 24, w: 131, h: 12 },
      { x: 436, y: 38, w: 150, h: 22 },
    ];
    for (const [name, r] of slots) for (const t of taken) expect(overlap(r, t), name).toBe(false);
    expect(POPUP_SLOT.x).toBeGreaterThanOrEqual(TABLE.left);
    expect(POPUP_SLOT.x + POPUP_SLOT.w).toBeLessThanOrEqual(TABLE.laneWallX);
    expect(POPUP_SLOT.y + POPUP_SLOT.h).toBeLessThan(TOUCH.flipperZoneY);
  });

  it('draws the game over and win cards with 0 and 10 scores, and the initials entry', async () => {
    const { board } = await import('./score-board');
    const draw = await renderer();
    const sample = Array.from({ length: 10 }, (_, i) => ({ initials: i === 9 ? '' : 'AB', score: 1000 - i, level: i % 6, won: i === 0, date: 'd' }));
    const touch: TouchView = { enabled: true, isDown: () => false };
    for (const table of [[], sample]) {
      for (const status of ['gameOver', 'won'] as const) {
        for (const phase of ['shown', 'entering', 'saved'] as const) {
          const world = new World();
          world.game.status = status;
          world.game.score = 5000;
          board.table = [...table];
          board.phase = phase;
          board.rank = phase === 'saved' ? 0 : -1;
          draws(draw, world, 2, touch);
        }
      }
    }
    board.phase = 'idle';
  });

  describe('issue 2b: difficulty', () => {
    /** A renderer whose frame context records the text it draws. */
    async function recording() {
      const { createRenderer } = await import('./render');
      const texts: string[] = [];
      const store: Record<string | symbol, unknown> = {};
      const ctx = new Proxy(store, {
        get: (target, prop) =>
          prop in target
            ? target[prop]
            : (...args: unknown[]) => {
                calls++;
                if (prop === 'fillText') texts.push(String(args[0]));
                return { addColorStop: () => undefined };
              },
        set: (target, prop, value) => {
          target[prop] = value;
          return true;
        },
      });
      const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx };
      return { draw: createRenderer(canvas as unknown as HTMLCanvasElement), texts };
    }
    const touch: TouchView = { enabled: true, isDown: () => false };

    it('draws the start card with each choice, and the HUD tag of the difficulty', async () => {
      const { board } = await import('./score-board');
      const { draw, texts } = await recording();
      for (const d of DIFFICULTY_IDS) {
        for (const view of [touch, undefined]) {
          board.showTitle();
          board.choice = d;
          const world = new World();
          setDifficulty(world.game, d, 0);
          texts.length = 0;
          draws(draw, world, 1, view);
          expect(texts).toContain('Pony Pinball');
          expect(texts).toContain(view ? 'Tap to start' : 'Press Enter or click to start');
          expect(texts).toContain(`First door at ${targetFor(LEVELS[0]!, d).toLocaleString('en-US')} points  ·  the star at ${targetFor(LEVELS[FINAL_LEVEL]!, d).toLocaleString('en-US')}`);
          // The HUD tag: the letter and the name.
          expect(texts).toContain(infoOf(d).tag);
          expect(texts).toContain(infoOf(d).label.toUpperCase());
        }
      }
      board.phase = 'idle';
    });

    it('draws the end cards with tabs (0 and 10 entries, each tab active) and the picker once the entry is done', async () => {
      const { board } = await import('./score-board');
      const { draw, texts } = await recording();
      const sample = Array.from({ length: 10 }, (_, i) => ({ initials: 'AB', score: 1000 - i, level: i % 6, won: i === 0, date: 'd' }));
      for (const tab of DIFFICULTY_IDS) {
        for (const table of [[], sample]) {
          for (const phase of ['entering', 'saved', 'shown'] as const) {
            for (const status of ['gameOver', 'won'] as const) {
              const world = new World();
              setDifficulty(world.game, 'hard', 0);
              world.game.status = status;
              world.game.score = 5000;
              board.tables = { easy: [...table], normal: [...table], hard: [...table] };
              board.difficulty = 'hard';
              board.tab = tab;
              board.choice = 'easy';
              board.phase = phase;
              board.rank = phase === 'saved' ? 0 : -1;
              texts.length = 0;
              draws(draw, world, 1, touch);
              for (const { label } of DIFFICULTIES) expect(texts.filter((t) => t === label).length, `${phase} ${tab}`).toBe(phase === 'entering' ? 1 : 2);
              expect(texts.includes('NEXT GAME')).toBe(phase !== 'entering');
              const empty = table.length === 0 && !(phase === 'entering' && tab === 'hard');
              expect(texts.includes('No scores yet')).toBe(empty);
              // While entering, the played tab shows the entry being typed in its row.
              if (table.length > 0) expect(texts).toContain('1,000');
            }
          }
        }
      }
      board.phase = 'idle';
    });
  });
});

describe('issue 3a: missions', () => {
  /** A renderer whose frame context records the text it draws. */
  async function recording() {
    const { createRenderer } = await import('./render');
    const texts: string[] = [];
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get: (target, prop) =>
        prop in target
          ? target[prop]
          : (...args: unknown[]) => {
              calls++;
              if (prop === 'fillText') texts.push(String(args[0]));
              return { addColorStop: () => undefined };
            },
      set: (target, prop, value) => {
        target[prop] = value;
        return true;
      },
    });
    const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx };
    return { draw: createRenderer(canvas as unknown as HTMLCanvasElement), texts };
  }

  it('draws the mission line, the banner with its reward, and the set waiting for its multiball', async () => {
    const { missionPlay } = await import('./missions-feature');
    const { BANNER_MS } = await import('./render/multiball');
    const { draw, texts } = await recording();
    const world = new World();
    world.game.status = 'playing';
    const ball = world.balls[0]!;
    draws(draw, world, 1);
    expect(texts).toContain('BUTTERCUP NAP');
    expect(texts).toContain('0/2');
    world.shot('saucer', 'side-saucer', ball);
    texts.length = 0;
    draws(draw, world, 1);
    expect(texts).toContain('1/2');
    world.shot('saucer', 'side-saucer', ball);
    texts.length = 0;
    draws(draw, world, 10);
    expect(texts).toContain('BUTTERCUP NAP DONE!');
    expect(texts).toContain('+2,000 · MAGIC FULL');
    expect(texts).toContain('PETAL DROP');

    // Mission 3 with the ball off the plunger: the multiball banner first, then the mission's.
    Matter.Body.setPosition(world.ball, { x: 280, y: 420 });
    missionPlay(world).state.index = 2;
    world.shot('ramp', 'left-ramp', ball);
    world.shot('ramp', 'left-ramp', ball);
    texts.length = 0;
    draws(draw, world, 3);
    expect(world.multiballActive).toBe(true);
    expect(texts).toContain('ALL DONE · MULTIBALL!');
    expect(texts).toContain('MULTIBALL');
    expect(texts).not.toContain('OVER THE MEADOW DONE!');
    for (let i = 0; i < Math.ceil(BANNER_MS / (1000 / 60)); i++) world.step(NO_CONTROLS);
    texts.length = 0;
    draws(draw, world, 3);
    expect(texts).toContain('OVER THE MEADOW DONE!');
    expect(texts).toContain('+5,000 · MULTIBALL!');
  });

  it('lights every mission of every table, and nothing while the set waits', async () => {
    const { MISSION_SETS } = await import('./mission-sets');
    const { missionPlay } = await import('./missions-feature');
    const draw = await renderer();
    for (let level = 0; level < LEVELS.length; level++) {
      const world = new World();
      world.jumpToLevel(level);
      for (let m = 0; m < MISSION_SETS[level]!.length; m++) {
        missionPlay(world).state.index = m;
        draws(draw, world, 2);
      }
      missionPlay(world).state.index = 3;
      draws(draw, world, 2);
    }
  });

  it('after mission 3 the banner waits for the multiball banner that started with it', async () => {
    const { bannerStart } = await import('./render/missions');
    const { BANNER_MS } = await import('./render/multiball');
    expect(bannerStart({ kind: 'mission', title: 'A', points: 1, at: 1000 }, 1000)).toBe(1000);
    expect(bannerStart({ kind: 'set', title: 'A', points: 1, at: 1000 }, 1017)).toBe(1017 + BANNER_MS);
    // A multiball from before (owed, or the last one) does not delay it.
    expect(bannerStart({ kind: 'set', title: 'A', points: 1, at: 1000 }, 500)).toBe(1000);
  });
});

describe('issue 3b: pony specials', () => {
  it.each(LEVELS.map((l, i) => [i, l.pony]))('draws level %i (%s) with its special at rest, set off, mid-way and after', async (level) => {
    const { triggerSpecial } = await import('./specials/index');
    const { butterfliesOf, butterflyPosition } = await import('./specials/butterflies');
    const { HUD_SLOTS } = await import('./render/hooks');
    const { PRISM_PILL } = await import('./render/specials/prism');
    const draw = await renderer();
    const world = new World();
    world.jumpToLevel(level as number);
    world.game.status = 'playing';
    draws(draw, world);
    triggerSpecial(world);
    draws(draw, world, 10);
    // Buttercup: a butterfly caught by a second ball (the burst, then the flutter back).
    const flies = butterfliesOf(world);
    if (flies) {
      const ball = world.addBall(butterflyPosition(flies.spec, 0, world.time + 2));
      draws(draw, world, 3);
      world.removeBall(ball);
    }
    draws(draw, world, 70);
    // Long enough for the apple to land and fade, the balloon to refill, the prism to rest and the gust to end.
    for (let i = 0; i < 12; i++) draws(draw, world, 60);
    // The prism's HUD pill sits in the top bar, clear of the score badge.
    const badge = HUD_SLOTS.badge;
    expect(PRISM_PILL.y + PRISM_PILL.h).toBeLessThanOrEqual(TABLE.hudHeight);
    expect(PRISM_PILL.y >= badge.y + badge.h || PRISM_PILL.x >= badge.x + badge.w).toBe(true);
  });
});

describe('issue 4a: light and dark mode', () => {
  const touch: TouchView = { enabled: true, isDown: () => false };

  it.each(LEVELS.map((l, i) => [i, l.pony]))('draws level %i (%s) in the dark, closed, open, with its special and a multiball', async (level) => {
    const { triggerSpecial } = await import('./specials/index');
    const { startMultiball } = await import('./multiball');
    const draw = await renderer();
    const world = new World();
    world.jumpToLevel(level as number);
    const dark = (frames = 3) => {
      calls = 0;
      for (let i = 0; i < frames; i++) {
        world.step(NO_CONTROLS);
        draw(world, touch, 'dark');
      }
      expect(calls).toBeGreaterThan(100);
    };
    dark();
    world.game.status = 'playing';
    world.forceDoorOpen();
    triggerSpecial(world);
    startMultiball(world);
    dark(60);
  });

  it('draws every card in the dark: start, pause, transition, game over and win with their tables and the entry, the win count-up', async () => {
    const { board } = await import('./score-board');
    const draw = await renderer();
    const frames = (world: World, n = 3) => {
      calls = 0;
      for (let i = 0; i < n; i++) {
        world.step(NO_CONTROLS);
        draw(world, touch, 'dark');
      }
      expect(calls).toBeGreaterThan(100);
    };
    board.showTitle();
    frames(new World());
    board.phase = 'idle';
    const paused = new World();
    paused.game.status = 'paused';
    frames(paused);
    const moving = new World();
    moving.transition = { toLevel: 3, untilMs: moving.time + 1e6 };
    frames(moving);
    const sample = Array.from({ length: 10 }, (_, i) => ({ initials: 'AB', score: 1000 - i, level: i % 6, won: i === 0, date: 'd' }));
    for (const status of ['gameOver', 'won'] as const) {
      for (const phase of ['shown', 'entering', 'saved'] as const) {
        const world = new World();
        world.game.status = status;
        world.game.score = 5000;
        board.tables = { easy: [...sample], normal: [...sample], hard: [] };
        board.phase = phase;
        board.rank = phase === 'saved' ? 0 : -1;
        frames(world, 2);
      }
    }
    board.phase = 'idle';
    const final = new World();
    final.jumpToLevel(FINAL_LEVEL);
    final.forceDoorOpen();
    final.game.status = 'playing';
    win(final.game, 2700);
    frames(final, 60);
  });

  it('the backdrop is dark by night (average brightness under 35 %) and light by day (over 65 %)', async () => {
    const { themeFor } = await import('./theme');
    // The backdrop's big fills by the share of the 600 x 970 view they cover: the playfield
    // gradient (about 75 %), the cabinet around it (about 18 %) and the HUD panel (7 %).
    const brightness = (color: string) => {
      const n = parseInt(color.slice(1), 16);
      return (((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3 / 255;
    };
    for (const level of LEVELS) {
      for (const mode of ['light', 'dark'] as const) {
        const t = themeFor(level, mode);
        const field = (brightness(t.bgTop) + brightness(t.bgBottom)) / 2;
        const hud = (brightness(t.hud) + brightness(t.hudBottom)) / 2;
        const average = 0.75 * field + 0.18 * brightness(t.cabinet) + 0.07 * hud;
        if (mode === 'dark') expect(average, `${level.pony} dark`).toBeLessThan(0.35);
        else expect(average, `${level.pony} light`).toBeGreaterThan(0.65);
      }
    }
  });

  it('switching the mode rebuilds the backdrop, the glass and the cached sprites once, also mid-ball and while paused', async () => {
    const { createRenderer } = await import('./render');
    const { DRAW_HOOKS } = await import('./render/index');
    const { triggerSpecial } = await import('./specials/index');
    // Calls per canvas: the frame's own canvas first, then the backdrop, the glass and every sprite (rails, specials).
    const perCanvas: number[] = [];
    const g = globalThis as Record<string, unknown>;
    const before = g.document;
    const counting = () => {
      const i = perCanvas.push(0) - 1;
      const store: Record<string | symbol, unknown> = {};
      const gradient = { addColorStop: () => undefined };
      const ctx = new Proxy(store, {
        get: (target, prop) =>
          prop in target
            ? target[prop]
            : () => {
                perCanvas[i]!++;
                return gradient;
              },
        set: (target, prop, value) => {
          target[prop] = value;
          return true;
        },
      });
      return { width: 0, height: 0, style: {}, getContext: () => ctx };
    };
    g.document = { createElement: () => counting() };
    try {
      let backdrops = 0;
      const themes: { mode: string }[] = [];
      const hooks = {
        ...DRAW_HOOKS,
        backdrop: [...DRAW_HOOKS.backdrop, () => void backdrops++],
        cards: [...DRAW_HOOKS.cards, (_c: CanvasRenderingContext2D, f: DrawFrame) => void (themes.includes(f.theme) || themes.push(f.theme))],
      };
      const draw = createRenderer(counting() as unknown as HTMLCanvasElement, hooks);
      const world = new World();
      world.game.status = 'playing';
      triggerSpecial(world); // Buttercup: ramps (the rails sprite) and butterflies (special sprites)
      const run = (mode: 'light' | 'dark', n: number) => {
        for (let i = 0; i < n; i++) {
          if (world.game.status !== 'paused') world.step(NO_CONTROLS);
          draw(world, touch, mode);
        }
      };
      /** Calls made on the cached canvases (all but the frame's own; from `first` on) while `fn` runs. */
      const cachedWork = (fn: () => void, first = 1) => {
        const sum = () => perCanvas.slice(first).reduce((a, b) => a + b, 0);
        const at = sum();
        fn();
        return sum() - at;
      };
      /** Calls on the sprites alone (the rails and the specials), after the backdrop and the glass. */
      const spriteWork = (fn: () => void) => cachedWork(fn, 3);
      run('light', 5);
      expect(backdrops).toBe(1);
      // Steady frames touch no cache.
      expect(cachedWork(() => run('light', 5))).toBe(0);
      // Mid-ball: one rebuild of everything cached, then nothing again.
      expect(cachedWork(() => run('dark', 1))).toBeGreaterThan(500);
      expect(backdrops).toBe(2);
      expect(cachedWork(() => run('dark', 5))).toBe(0);
      expect(backdrops).toBe(2);
      // The sprites are drawn again in the new mode too.
      expect(spriteWork(() => run('light', 1))).toBeGreaterThan(50);
      expect(spriteWork(() => run('dark', 1))).toBeGreaterThan(50);
      expect(backdrops).toBe(4);
      // Paused: the same.
      world.game.status = 'paused';
      expect(cachedWork(() => run('light', 1))).toBeGreaterThan(500);
      expect(cachedWork(() => run('light', 5))).toBe(0);
      expect(backdrops).toBe(5);
      expect(themes.map((t) => t.mode)).toEqual(['light', 'dark', 'light', 'dark', 'light']);
    } finally {
      g.document = before;
    }
  });
});
