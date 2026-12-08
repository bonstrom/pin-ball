import { describe, expect, it } from 'vitest';
import { PERF_WINDOW, PerfRecorder, perfRequested, Ring } from './perf';

describe('ring statistics', () => {
  it('gives average, percentiles and worst', () => {
    const ring = new Ring(100);
    for (let i = 1; i <= 100; i++) ring.push(i);
    expect(ring.stats()).toEqual({ avg: 50.5, p10: 10, p50: 50, p95: 95, max: 100, count: 100 });
  });

  it('keeps only the last `size` samples', () => {
    const ring = new Ring(3);
    for (const v of [100, 1, 2, 3]) ring.push(v);
    expect(ring.stats()).toMatchObject({ avg: 2, max: 3, count: 3 });
  });

  it('is all zeros when empty', () => {
    expect(new Ring(5).stats()).toEqual({ avg: 0, p10: 0, p50: 0, p95: 0, max: 0, count: 0 });
  });
});

/** One frame of the loop: `steps` physics steps, then a draw, at times in ms. */
function frame(perf: PerfRecorder, at: number, steps: number, updateMs = 2, drawMs = 5) {
  perf.frameStart(at, at);
  for (let i = 0; i < steps; i++) perf.stepDone();
  perf.updateEnd(at + updateMs);
  perf.drawEnd(at + updateMs + drawMs);
}

describe('perf recorder', () => {
  it('times frames, update, draw and steps', () => {
    const perf = new PerfRecorder(true);
    frame(perf, 0, 1);
    frame(perf, 20, 2, 4, 6);
    const s = perf.snapshot();
    expect(s.frameMs).toMatchObject({ avg: 20, count: 1 });
    expect(s.updateMs).toMatchObject({ avg: 3, max: 4 });
    expect(s.drawMs).toMatchObject({ avg: 5.5, max: 6 });
    expect(s.steps).toMatchObject({ avg: 1.5, max: 2 });
  });

  it('pairs a press with the draw after the step that used it', () => {
    const perf = new PerfRecorder(true);
    perf.press(10);
    // A frame with no step: the press waits.
    frame(perf, 12, 0);
    expect(perf.snapshot().inputDelayMs.count).toBe(0);
    // The next frame steps and draws: 30 + 2 + 5 - 10.
    frame(perf, 30, 1);
    expect(perf.snapshot().inputDelayMs).toMatchObject({ avg: 27, count: 1 });
    // Counted once only.
    frame(perf, 50, 1);
    expect(perf.snapshot().inputDelayMs.count).toBe(1);
    expect(perf.snapshot().presses).toBe(1);
  });

  it('counts flipper raises per side and resets', () => {
    const perf = new PerfRecorder(true);
    perf.flip('left');
    perf.flip('left');
    perf.flip('right');
    expect(perf.snapshot().flips).toEqual({ left: 2, right: 1 });
    perf.reset();
    expect(perf.snapshot().flips).toEqual({ left: 0, right: 0 });
    expect(perf.snapshot().frameMs.count).toBe(0);
  });

  it('covers the last PERF_WINDOW frames', () => {
    const perf = new PerfRecorder(true);
    for (let i = 0; i < PERF_WINDOW + 50; i++) frame(perf, i * 16, 1);
    expect(perf.snapshot().drawMs.count).toBe(PERF_WINDOW);
  });

  it('records nothing when off', () => {
    const perf = new PerfRecorder(false);
    perf.press(1);
    perf.flip('left');
    frame(perf, 0, 1);
    frame(perf, 16, 1);
    const s = perf.snapshot();
    expect(s.frameMs.count + s.updateMs.count + s.drawMs.count + s.inputDelayMs.count).toBe(0);
    expect(s.presses).toBe(0);
    expect(s.flips).toEqual({ left: 0, right: 0 });
  });

  it('is switched on by ?perf=1 only', () => {
    expect(perfRequested('?perf=1')).toBe(true);
    expect(perfRequested('?level=2&perf=1')).toBe(true);
    expect(perfRequested('')).toBe(false);
    expect(perfRequested('?perf=0')).toBe(false);
  });
});
