/**
 * Performance recorder for the `?perf=1` overlay and the `npm run perf` bench.
 *
 * Fixed-size ring buffers, no allocation per frame. When it is off (no `?perf=1`) every method
 * returns at once and nothing is recorded.
 *
 * Input delay is measured from a `pointerdown` / `keydown` (its `event.timeStamp`, same clock as
 * `performance.now()`) to the end of the first `draw()` after the physics step that used it.
 */

/** How many frames the statistics cover. */
export const PERF_WINDOW = 300;
/** Presses waiting for a step or a draw; more than this in one frame are dropped. */
const MAX_PENDING = 32;

export interface Stats {
  avg: number;
  /** 10th percentile: for frame times, close to the display's own frame time. */
  p10: number;
  p50: number;
  p95: number;
  max: number;
  /** Samples in the window. */
  count: number;
}

/** A ring of the last `size` numbers. */
export class Ring {
  private readonly data: Float64Array;
  private next = 0;
  /** Samples stored (at most `size`). */
  count = 0;

  constructor(readonly size: number) {
    this.data = new Float64Array(size);
  }

  push(value: number): void {
    this.data[this.next] = value;
    this.next = (this.next + 1) % this.size;
    if (this.count < this.size) this.count++;
  }

  clear(): void {
    this.next = 0;
    this.count = 0;
  }

  /** Average, 95th percentile and worst. `scratch` (at least `size` long) avoids allocating. */
  stats(scratch: Float64Array = new Float64Array(this.size)): Stats {
    const n = this.count;
    if (n === 0) return { avg: 0, p10: 0, p50: 0, p95: 0, max: 0, count: 0 };
    let sum = 0;
    for (let i = 0; i < n; i++) {
      scratch[i] = this.data[i]!;
      sum += this.data[i]!;
    }
    const sorted = scratch.subarray(0, n).sort();
    // Nearest rank: the smallest value with at least q of the samples at or below it.
    const at = (q: number) => sorted[Math.max(0, Math.ceil(q * n) - 1)]!;
    return { avg: sum / n, p10: at(0.1), p50: at(0.5), p95: at(0.95), max: sorted[n - 1]!, count: n };
  }
}

/** The numbers the overlay and the bench read. */
export interface PerfSnapshot {
  frameMs: Stats;
  updateMs: Stats;
  drawMs: Stats;
  steps: Stats;
  inputDelayMs: Stats;
  /** Presses seen and flipper raises (`paddle` events) since the last reset. */
  presses: number;
  flips: { left: number; right: number };
}

export class PerfRecorder {
  readonly frame = new Ring(PERF_WINDOW);
  readonly update = new Ring(PERF_WINDOW);
  readonly draw = new Ring(PERF_WINDOW);
  readonly steps = new Ring(PERF_WINDOW);
  readonly inputDelay = new Ring(PERF_WINDOW);
  presses = 0;
  readonly flips = { left: 0, right: 0 };

  private readonly scratch = new Float64Array(PERF_WINDOW);
  private lastFrame = -1;
  private frameStepCount = 0;
  private updateStart = 0;
  private drawStart = 0;
  /** Presses not yet used by a step. */
  private readonly waiting = new Float64Array(MAX_PENDING);
  private waitingCount = 0;
  /** Presses used by a step, waiting for the next draw to end. */
  private readonly used = new Float64Array(MAX_PENDING);
  private usedCount = 0;

  constructor(readonly enabled: boolean) {}

  /** A key or pointer went down at `timeStamp` (`event.timeStamp`). */
  press(timeStamp: number): void {
    if (!this.enabled) return;
    this.presses++;
    if (this.waitingCount < MAX_PENDING) this.waiting[this.waitingCount++] = timeStamp;
  }

  /** A flipper went up (one `paddle` event). */
  flip(side: 'left' | 'right'): void {
    if (!this.enabled) return;
    this.flips[side]++;
  }

  /** Start of an animation frame: `frameTime` is the rAF timestamp, `now` is `performance.now()`. */
  frameStart(frameTime: number, now: number): void {
    if (!this.enabled) return;
    if (this.lastFrame >= 0) this.frame.push(frameTime - this.lastFrame);
    this.lastFrame = frameTime;
    this.frameStepCount = 0;
    this.updateStart = now;
  }

  /** One physics step ran; presses so far have now been used. */
  stepDone(): void {
    if (!this.enabled) return;
    this.frameStepCount++;
    for (let i = 0; i < this.waitingCount && this.usedCount < MAX_PENDING; i++) this.used[this.usedCount++] = this.waiting[i]!;
    this.waitingCount = 0;
  }

  /** All steps of this frame ran; drawing starts. */
  updateEnd(now: number): void {
    if (!this.enabled) return;
    this.update.push(now - this.updateStart);
    this.steps.push(this.frameStepCount);
    this.drawStart = now;
  }

  /** The frame's draw ended: presses used by a step are now on screen. */
  drawEnd(now: number): void {
    if (!this.enabled) return;
    this.draw.push(now - this.drawStart);
    for (let i = 0; i < this.usedCount; i++) this.inputDelay.push(now - this.used[i]!);
    this.usedCount = 0;
  }

  /** Forget everything (the bench calls this when a run starts). */
  reset(): void {
    for (const ring of [this.frame, this.update, this.draw, this.steps, this.inputDelay]) ring.clear();
    this.presses = 0;
    this.flips.left = 0;
    this.flips.right = 0;
    this.lastFrame = -1;
    this.waitingCount = 0;
    this.usedCount = 0;
  }

  snapshot(): PerfSnapshot {
    return {
      frameMs: this.frame.stats(this.scratch),
      updateMs: this.update.stats(this.scratch),
      drawMs: this.draw.stats(this.scratch),
      steps: this.steps.stats(this.scratch),
      inputDelayMs: this.inputDelay.stats(this.scratch),
      presses: this.presses,
      flips: { ...this.flips },
    };
  }
}

/** The page asked for performance numbers: `?perf=1`. Works on the live site (not dev-only). */
export function perfRequested(search: string): boolean {
  return new URLSearchParams(search).get('perf') === '1';
}
