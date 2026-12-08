/**
 * Draw hooks: the seam through which later issues draw their elements without editing
 * `src/render.ts`. A drawing module exports a `Drawing` and is listed in `src/render/index.ts`.
 *
 *   export const toysDrawing: Drawing = { backdrop: drawSaucerDimples, underBall: drawSpinners };
 *   // src/render/index.ts:  const DRAWINGS: Drawing[] = [toysDrawing];
 *
 * Coordinates: `hud` hooks draw in HUD coordinates (the top bar, 0..TABLE.width × 0..TABLE.hudHeight);
 * every other hook draws in table coordinates (y = 0 is the top of the table, below the HUD).
 * Each hook call is wrapped in `save()` / `restore()`.
 *
 * Colours come from `frame.theme` (and `mix` / `rgba` of its colours), not from new colour
 * literals. A literal that must stay the same in light and dark mode gets `// mode-independent`.
 */
import type { SymbolKind } from '../symbols';
import type { Point } from '../table';
import type { Theme } from '../theme';
import type { TouchView } from '../touch';
import type { Ball, World } from '../world';

/** One line of a card: [text, size, weight, colour]. */
export type CardLine = [string, number, string, string];

export interface DrawBallOptions {
  /** `performance.now()` of the frame (the ball's swirl turns with it). */
  now: number;
  /** Recent positions, oldest first, drawn as a fading trail. */
  trail?: Point[];
  /** Size relative to a normal ball (an upper-layer ball is drawn slightly larger). Default 1. */
  scale?: number;
  /** How high the ball looks above the table: the cast shadow's height. Default 6. */
  lift?: number;
}

/**
 * The shared drawing helpers. They work on any context `c` (the frame or the cached backdrop),
 * except `popup` and `burst`, which add to the renderer's own effect lists.
 */
export interface Kit {
  /** A soft glow behind whatever is drawn next; also sets fill and stroke to `color`. */
  glow(c: CanvasRenderingContext2D, color: string, blur?: number, alpha?: number): void;
  noGlow(c: CanvasRenderingContext2D): void;
  /** The next shape casts a soft shadow down-right; `height` is how far it stands off the table. */
  dropShadow(c: CanvasRenderingContext2D, height: number, alpha?: number): void;
  line(c: CanvasRenderingContext2D, a: Point, b: Point, width: number): void;
  circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill?: boolean): void;
  /** Text in the game's rounded font, centred vertically on `y`, with an optional soft white outline. */
  text(
    c: CanvasRenderingContext2D,
    value: string,
    x: number,
    y: number,
    size: number,
    align?: CanvasTextAlign,
    weight?: string,
    outline?: number,
  ): void;
  /** A raised candy-stick wall along a polyline. */
  candyPath(c: CanvasRenderingContext2D, points: Point[], width: number, color: string): void;
  /** A rounded progress bar filled to `k` (0..1) with a gradient through `colors`. */
  bar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, colors: string[], pulse?: number): void;
  /** A rounded card in the middle of the table over a dimmed table, like the pause card. */
  card(c: CanvasRenderingContext2D, lines: CardLine[], symbol: SymbolKind | null, now: number, alpha?: number): void;
  /** A score-style text that floats up and fades out. */
  popup(x: number, y: number, value: string, color: string, size?: number, maxMs?: number): void;
  /** A burst of sparks, hearts and dots. */
  burst(x: number, y: number, color: string, count: number, speed: number): void;
  /** The pearly ball, with its trail and shadow. */
  drawBall(c: CanvasRenderingContext2D, ball: Ball, options: DrawBallOptions): void;
}

/** What every hook is handed. */
export interface DrawFrame {
  world: World;
  /** `performance.now()` of this frame. */
  now: number;
  theme: Theme;
  kit: Kit;
  /** The touch controls, or null on a keyboard. */
  touch: TouchView | null;
  /** 0..1 brightness of a flashing element by body label (see `World.flash`). */
  lit: (label: string) => number;
}

export type DrawHook = (c: CanvasRenderingContext2D, frame: DrawFrame) => void;

/** The points in the frame where hooks run. */
export interface DrawHooks {
  /** Once per table, into the cached backdrop: static parts (ramp mouths, saucer dimples). */
  backdrop: DrawHook[];
  /** Every frame, after the table elements and before the plunger, flippers and balls. */
  underBall: DrawHook[];
  /** Every frame, after the balls and before sparks, glass and cards (rails, upper-layer balls). */
  overBall: DrawHook[];
  /** Every frame, after the core HUD, in HUD coordinates. */
  hud: DrawHook[];
  /** Every frame, last of all, over the cards (game over, win, pause). */
  cards: DrawHook[];
}

/** One drawing module: the hooks it adds, each optional. */
export type Drawing = Partial<Record<keyof DrawHooks, DrawHook>>;

/** Collects the hooks of `drawings`, in list order. */
export function collectHooks(drawings: readonly Drawing[]): DrawHooks {
  const hooks: DrawHooks = { backdrop: [], underBall: [], overBall: [], hud: [], cards: [] };
  for (const drawing of drawings) {
    for (const point of Object.keys(hooks) as (keyof DrawHooks)[]) {
      const hook = drawing[point];
      if (hook) hooks[point].push(hook);
    }
  }
  return hooks;
}

/** The balls the core renderer draws: lower layer, `live` or `captured`. Upper-layer balls are left to issue 1a. */
export function ballsDrawnByCore(world: World): Ball[] {
  return world.balls.filter((b) => b.layer === 'lower' && b.state !== 'parked');
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Reserved places for later issues' HUD and table text. Nothing is drawn in them by the core.
 * HUD slots are in HUD coordinates (top bar, 600 × 70); `popup` is in table coordinates.
 *
 * Top bar today: left = level and pony (y 14), score (y 43), best (y 62); centre (x 200..415) =
 * door progress text (y 12) and bar (y 20..30) with a heart; right = balls left (y 24..36) and the
 * magic label (y 44) and bar (x 436..586, y 52..60).
 */
export const HUD_SLOTS = {
  /** Mission line (issue 3a), under the door progress bar. */
  mission: { x: 200, y: 34, w: 230, h: 14 },
  /** Top bar, from the right: the mute icon (issue 1f). */
  mute: { x: 564, y: 2, w: 22, h: 20 },
  /** Top bar, second from the right: the sun / moon icon (issue 4a). */
  mode: { x: 538, y: 2, w: 22, h: 20 },
  /** Top bar, third from the right: the difficulty tag, e.g. "NORMAL" (issue 2b). */
  difficulty: { x: 476, y: 4, w: 56, h: 16 },
  /** Score badge (multiball "×2", issue 1c), right of the score (which ends near x 166 at 8 digits). */
  badge: { x: 168, y: 36, w: 28, h: 14 },
} as const satisfies Record<string, Rect>;

/**
 * The popup area in table coordinates: centre of the table, above the flippers. Banners, combo,
 * skill shot and the end-of-ball bonus count-up go here.
 */
export const POPUP_SLOT: Rect = { x: 117.5, y: 440, w: 320, h: 150 };
