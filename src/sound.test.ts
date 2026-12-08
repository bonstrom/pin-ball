import { describe, expect, it } from 'vitest';
import { play, SOUNDS, unlockAudio } from './sound';
import type { GameEvent } from './world';

const EVENTS: GameEvent[] = [
  'bumper', 'slingshot', 'target', 'bank', 'rollover', 'paddle', 'drain', 'ballSaved', 'fire', 'launch', 'doorOpen', 'levelUp', 'victory',
];

describe('sounds', () => {
  it.each(EVENTS)('%s has valid notes', (event) => {
    const notes = SOUNDS[event];
    expect(notes.length).toBeGreaterThan(0);
    for (const [from, to, at, duration, , volume] of notes) {
      expect(from).toBeGreaterThan(20);
      expect(to).toBeGreaterThan(20);
      expect(at).toBeGreaterThanOrEqual(0);
      // Longer than the 8 ms attack, so the envelope ramps stay in order.
      expect(duration).toBeGreaterThan(0.02);
      expect(volume).toBeGreaterThan(0);
      expect(volume).toBeLessThanOrEqual(1);
    }
  });

  it('the jingles are proper tunes, longest for victory', () => {
    const length = (e: GameEvent) => Math.max(...SOUNDS[e].map(([, , at, d]) => at + d));
    for (const e of ['doorOpen', 'levelUp', 'victory'] as const) expect(SOUNDS[e].length).toBeGreaterThanOrEqual(4);
    expect(length('victory')).toBeGreaterThan(length('levelUp'));
    expect(length('victory')).toBeGreaterThan(length('doorOpen'));
  });

  it('plays every note of a sound through Web Audio', () => {
    const started: number[] = [];
    const param = () => ({ setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined });
    class FakeAudio {
      state = 'running';
      currentTime = 1;
      destination = {};
      resume() {}
      createOscillator() {
        return { type: '', frequency: param(), connect: (g: unknown) => g, start: (t: number) => started.push(t), stop: () => undefined };
      }
      createGain() {
        return { gain: param(), connect: (d: unknown) => d };
      }
    }
    (globalThis as Record<string, unknown>).AudioContext = FakeAudio;
    unlockAudio();
    play('victory');
    expect(started).toHaveLength(SOUNDS.victory.length);
    expect(Math.min(...started)).toBe(1);
  });

  it('an event with no sound in the table is silent', () => {
    const missing = 'notYetVoiced' as GameEvent;
    expect(SOUNDS[missing]).toEqual([]);
    expect(() => play(missing)).not.toThrow();
  });
});
