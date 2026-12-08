import { beforeEach, describe, expect, it } from 'vitest';
import {
  ATTACK,
  advance,
  compile,
  envelope,
  LOOKAHEAD,
  loopBeats,
  MODES,
  MusicPlayer,
  MUSIC_LEVEL,
  newCursor,
  nextTime,
  noteHz,
  pitchClass,
  RELEASE,
  rescale,
  resume,
  TICK_MS,
  TUNES,
  VOICE_VOLUME,
  type Host,
  type Scheduled,
  type Tune,
} from './music';
import { LEVELS } from './levels';
import { isMasterMuted, play, setMasterMuted, unlockAudio, VOLUME } from './sound';

const midiOf = (hz: number) => 69 + 12 * Math.log2(hz / 440);

// ---------- a stub AudioContext ----------

interface Created {
  type: string;
  hz: number;
  start: number;
  stop: number;
  to: unknown;
}

class StubParam {
  value = 1;
  setValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setTargetAtTime(v: number) {
    this.value = v;
  }
}

class StubNode {
  gain = new StubParam();
  connected: unknown = null;
  connect(to: unknown) {
    this.connected = to;
    return to;
  }
  disconnect() {
    this.connected = null;
  }
}

class StubContext {
  state = 'running';
  currentTime = 0;
  destination = new StubNode();
  oscillators: Created[] = [];
  gains: StubNode[] = [];
  resume() {}
  createGain() {
    const g = new StubNode();
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    const rec: Created = { type: '', hz: 0, start: -1, stop: -1, to: null };
    this.oscillators.push(rec);
    const node = {
      set type(t: string) {
        rec.type = t;
      },
      frequency: {
        set value(v: number) {
          rec.hz = v;
        },
        setValueAtTime: (v: number) => (rec.hz = v),
        exponentialRampToValueAtTime: () => undefined,
      },
      connect: (to: unknown) => {
        rec.to = to;
        return to;
      },
      start: (t: number) => (rec.start = t),
      stop: (t: number) => (rec.stop = t),
    };
    return node;
  }
}

/** A fake interval timer the test fires by hand. */
class FakeTimers {
  handle = 0;
  active = new Map<number, () => void>();
  set(fn: () => void) {
    this.active.set(++this.handle, fn);
    return this.handle;
  }
  clear(h: unknown) {
    this.active.delete(h as number);
  }
  fire() {
    for (const fn of [...this.active.values()]) fn();
  }
}

function setup() {
  const ctx = new StubContext();
  const output = new StubNode();
  let muted = false;
  const host: Host = {
    audio: () => ctx as unknown as BaseAudioContext,
    output: () => output as unknown as AudioNode,
    setMuted: (m) => (muted = m),
    isMuted: () => muted,
  };
  const timers = new FakeTimers();
  const player = new MusicPlayer(host, timers);
  /** Moves the clock forward in timer-sized steps, firing the timer each time. */
  const run = (seconds: number) => {
    const end = ctx.currentTime + seconds;
    while (ctx.currentTime < end - 1e-9) {
      ctx.currentTime += TICK_MS / 1000;
      timers.fire();
    }
  };
  return { ctx, output, player, timers, run };
}

// ---------- the tunes ----------

const peaks: Record<string, number> = {};

describe('tunes', () => {
  it('has one tune per level, each in its own key', () => {
    expect(TUNES).toHaveLength(LEVELS.length);
    expect(TUNES.map((t) => t.name)).toEqual(LEVELS.map((l) => l.pony));
    const keys = TUNES.map((t) => `${t.key.tonic} ${t.key.mode}`);
    expect(new Set(keys).size).toBe(TUNES.length);
  });

  it('parses note names', () => {
    expect(noteHz('A4')).toBeCloseTo(440, 6);
    expect(noteHz('C5')).toBeCloseTo(523.25, 1);
    expect(pitchClass('Bb')).toBe(10);
    expect(pitchClass('F#')).toBe(6);
  });

  describe.each(TUNES.map((t) => [t.name, t] as [string, Tune]))('%s', (_name, tune) => {
    const total = loopBeats(tune);

    it('is 8 to 16 bars long', () => {
      expect(tune.bars).toBeGreaterThanOrEqual(8);
      expect(tune.bars).toBeLessThanOrEqual(16);
    });

    it('keeps every note in its key (or a listed accidental)', () => {
      const allowed = new Set<number>([
        ...MODES[tune.key.mode].map((d) => (pitchClass(tune.key.tonic) + d) % 12),
        ...tune.accidentals.map(pitchClass),
      ]);
      for (const [, hz] of [...tune.melody, ...tune.bass]) {
        const midi = midiOf(hz);
        // Exactly in tune with the equal-tempered scale...
        expect(Math.abs(midi - Math.round(midi))).toBeLessThan(0.01);
        // ...and a note of the key.
        expect(allowed.has(((Math.round(midi) % 12) + 12) % 12)).toBe(true);
      }
    });

    it('keeps the melody between C4 and C6 and the bass between G2 and C4', () => {
      for (const [, hz] of tune.melody) {
        expect(hz).toBeGreaterThanOrEqual(noteHz('C4') - 0.01);
        expect(hz).toBeLessThanOrEqual(noteHz('C6') + 0.01);
      }
      for (const [, hz] of tune.bass) {
        expect(hz).toBeGreaterThanOrEqual(noteHz('G2') - 0.01);
        expect(hz).toBeLessThanOrEqual(noteHz('C4') + 0.01);
      }
    });

    it('fits every note inside the loop, so nothing runs over the loop end', () => {
      for (const [step, , length] of [...tune.melody, ...tune.bass]) {
        expect(step).toBeGreaterThanOrEqual(0);
        expect(length).toBeGreaterThan(0);
        expect(step + length).toBeLessThanOrEqual(total + 1e-9);
      }
    });

    it('fills each voice exactly to the loop end (no stray rest at the join)', () => {
      for (const voice of [tune.melody, tune.bass]) {
        const last = voice[voice.length - 1]!;
        expect(last[0] + last[2]).toBeCloseTo(total, 9);
        // Notes of one voice never overlap.
        for (let i = 1; i < voice.length; i++) expect(voice[i]![0]).toBeGreaterThanOrEqual(voice[i - 1]![0] + voice[i - 1]![2] - 1e-9);
      }
    });

    it('has notes long enough for the envelope, even at the fastest tempo', () => {
      for (const [, , length] of [...tune.melody, ...tune.bass]) {
        const seconds = (length * 60) / (tune.bpm * 1.15);
        expect(seconds).toBeGreaterThan(ATTACK * 3);
      }
    });

    it('never stacks more than four voices (notes and their short release tails)', () => {
      expect(tune.instrument.decay).toBeGreaterThan(0);
      expect(tune.instrument.decay).toBeLessThanOrEqual(1);
      // Worst case: every note sounding at once at its full volume.
      const notes = compile(tune);
      let worst = 0;
      for (const n of notes) {
        // Notes sounding (or releasing) at the start of this one.
        let sum = 0;
        for (const m of notes) {
          const end = m.beat + m.length + (RELEASE * tune.bpm) / 60;
          if (m.beat <= n.beat && end > n.beat) sum += VOICE_VOLUME[m.voice];
        }
        worst = Math.max(worst, sum);
      }
      expect(worst).toBeLessThan(4);
    });

    it('renders without clipping and without a click at the loop join', () => {
      const rate = 22050;
      const seconds = (total * 60) / tune.bpm;
      const n = Math.round(seconds * rate);
      const buffer = new Float32Array(n);
      for (const note of compile(tune)) {
        const type = note.voice === 0 ? tune.instrument.lead : tune.instrument.bass;
        const volume = VOICE_VOLUME[note.voice] * MUSIC_LEVEL;
        const dur = (note.length * 60) / tune.bpm;
        const from = Math.round(((note.beat * 60) / tune.bpm) * rate);
        const to = from + Math.ceil((dur + RELEASE) * rate);
        for (let i = from; i < to; i++) {
          const t = (i - from) / rate;
          const phase = (t * note.hz) % 1;
          const wave =
            type === 'sine' ? Math.sin(2 * Math.PI * phase)
            : type === 'square' ? (phase < 0.5 ? 1 : -1)
            : type === 'sawtooth' ? 2 * phase - 1
            : 1 - 4 * Math.abs(phase - 0.5);
          // A tail that runs past the loop end wraps to the start, as it does when looping.
          buffer[i % n]! += volume * envelope(t, dur, tune.instrument.decay) * wave;
        }
      }
      let peak = 0;
      let maxStep = 0;
      for (let i = 0; i < n; i++) {
        peak = Math.max(peak, Math.abs(buffer[i]!));
        if (i > 0) maxStep = Math.max(maxStep, Math.abs(buffer[i]! - buffer[i - 1]!));
      }
      expect(peak).toBeGreaterThan(0.001); // not silent
      expect(peak).toBeLessThan(VOLUME * 0.55); // about half of one sound-effect note, nowhere near 1.0
      peaks[tune.name] = peak;
      // The step from the last sample to the first is no bigger than the steps inside the tune.
      expect(Math.abs(buffer[0]! - buffer[n - 1]!)).toBeLessThanOrEqual(maxStep);
    });
  });
});

describe('envelope', () => {
  it('rises, decays to the end level, then fades to silence', () => {
    expect(envelope(0, 1, 0.2)).toBe(0);
    expect(envelope(ATTACK, 1, 0.2)).toBeCloseTo(1, 6);
    expect(envelope(1, 1, 0.2)).toBeCloseTo(0.2, 6);
    expect(envelope(1 + RELEASE, 1, 0.2)).toBe(0);
    expect(envelope(5, 1, 0.2)).toBe(0);
  });
});

// ---------- the scheduler as a function of time ----------

describe('advance', () => {
  const tune = TUNES[0]!;
  const perLoop = compile(tune).length;
  const secondsPerLoop = (loopBeats(tune) * 60) / tune.bpm;

  it('queues the notes of the next 200 ms, never one in the past', () => {
    const cursor = newCursor(tune, 1);
    const out: Scheduled[] = [];
    advance(cursor, 0.9, LOOKAHEAD, out);
    expect(out.length).toBeGreaterThan(0);
    for (const s of out) {
      expect(s.time).toBeGreaterThanOrEqual(0.9);
      expect(s.time).toBeLessThan(0.9 + LOOKAHEAD);
    }
    // Nothing at all before the tune starts.
    const early = newCursor(tune, 5);
    const none: Scheduled[] = [];
    advance(early, 1, LOOKAHEAD, none);
    expect(none).toHaveLength(0);
  });

  it('queues each note of two consecutive loops exactly once, whatever the step of the clock', () => {
    for (const step of [0.01, 0.05, 0.173]) {
      const cursor = newCursor(tune, 2);
      const seen: Scheduled[] = [];
      for (let now = 0; now < 2 + 2 * secondsPerLoop + 1; now += step) {
        const out: Scheduled[] = [];
        advance(cursor, now, LOOKAHEAD, out);
        for (const s of out) expect(s.time).toBeGreaterThanOrEqual(now);
        seen.push(...out);
      }
      const inTwoLoops = seen.filter((s) => s.time < 2 + 2 * secondsPerLoop - 1e-9);
      expect(inTwoLoops).toHaveLength(2 * perLoop);
      // Distinct (time, voice, hz): no note queued twice.
      const keys = new Set(seen.map((s) => `${s.time.toFixed(6)}/${s.note.voice}/${s.note.hz.toFixed(2)}`));
      expect(keys.size).toBe(seen.length);
      // The second loop is the first, one loop later (seamless).
      const first = seen.slice(0, perLoop);
      const second = seen.slice(perLoop, 2 * perLoop);
      first.forEach((s, i) => expect(second[i]!.time - s.time).toBeCloseTo(secondsPerLoop, 6));
    }
  });

  it('after a long gap (a tab hidden for a minute) queues only notes that are still ahead, and carries on', () => {
    const cursor = newCursor(tune, 1);
    const out: Scheduled[] = [];
    advance(cursor, 0.8, LOOKAHEAD, out);
    out.length = 0;
    advance(cursor, 61.3, LOOKAHEAD, out);
    for (const s of out) {
      expect(s.time).toBeGreaterThanOrEqual(61.3);
      expect(s.time).toBeLessThan(61.3 + LOOKAHEAD);
    }
    // No pile-up: no more than a window's worth of notes.
    expect(out.length).toBeLessThan(perLoop / 4);
    const next: Scheduled[] = [];
    advance(cursor, 61.5, LOOKAHEAD, next);
    for (const s of next) expect(s.time).toBeGreaterThanOrEqual(61.5);
  });

  it('keeps the beat grid when the tempo changes in the middle of a bar', () => {
    const cursor = newCursor(tune, 0);
    const out: Scheduled[] = [];
    const spb = 60 / tune.bpm;
    advance(cursor, 0, 1.3 * spb, out); // beats 0..1.3 queued
    const beforeChange = out.length;
    const boundary = nextTime(cursor); // the next note, e.g. beat 2
    expect(boundary).toBeGreaterThanOrEqual(1.3 * spb - 1e-9);
    rescale(cursor, 1.15);
    expect(nextTime(cursor)).toBeCloseTo(boundary, 9); // no jump at the change
    advance(cursor, boundary, 10, out);
    expect(out.length).toBeGreaterThan(beforeChange);
    // From here on, notes come 1.15 times faster.
    const later = out.slice(beforeChange);
    const leadNotes = later.filter((s) => s.note.voice === 0);
    const a = leadNotes[0]!;
    const b = leadNotes[1]!;
    expect((b.time - a.time) / ((b.note.beat - a.note.beat) * spb)).toBeCloseTo(1 / 1.15, 6);
    for (let i = 1; i < later.length; i++) expect(later[i]!.time).toBeGreaterThanOrEqual(later[i - 1]!.time);
  });

  it('resume carries on from the next unqueued note', () => {
    const cursor = newCursor(tune, 0);
    const out: Scheduled[] = [];
    advance(cursor, 0, 3, out);
    const queued = out.length;
    resume(cursor, 100);
    advance(cursor, 100, 0.01, out);
    expect(out.length).toBe(queued + 1); // the very next note, at time 100
    expect(out[queued]!.time).toBe(100);
  });
});

// ---------- the player ----------

describe('MusicPlayer', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('does nothing before audio is unlocked, and starts when asked again', () => {
    const player = new MusicPlayer({ audio: () => null, output: () => null, setMuted: () => undefined, isMuted: () => false }, t.timers);
    player.setTrack(0);
    expect(player.current).toBe(-1);
    expect(t.timers.active.size).toBe(0);
  });

  it('queues notes from a timer, ahead of the clock, and stops with setTrack(-1)', () => {
    t.player.setTrack(0);
    expect(t.player.running).toBe(true);
    t.run(2);
    expect(t.ctx.oscillators.length).toBeGreaterThan(5);
    for (const o of t.ctx.oscillators) expect(o.start).toBeGreaterThanOrEqual(0.04);
    t.player.setTrack(-1);
    expect(t.player.running).toBe(false);
    const n = t.ctx.oscillators.length;
    t.run(2);
    expect(t.ctx.oscillators.length).toBe(n);
  });

  it('plays two loops with every note exactly once', () => {
    t.player.setTrack(0);
    const tune = TUNES[0]!;
    t.run(2 * ((loopBeats(tune) * 60) / tune.bpm));
    const starts = t.ctx.oscillators.map((o) => o.start);
    expect(new Set(starts.map((s, i) => `${s.toFixed(6)}/${t.ctx.oscillators[i]!.hz.toFixed(2)}`)).size).toBe(starts.length);
    // At least two loops' worth, and not more than two loops plus the lookahead.
    const perLoop = compile(tune).length;
    expect(starts.length).toBeGreaterThanOrEqual(2 * perLoop - 4);
    expect(starts.length).toBeLessThanOrEqual(2 * perLoop + 8);
  });

  it('setTrack to the same track does not restart it', () => {
    t.player.setTrack(2);
    t.run(1);
    const oscillators = t.ctx.oscillators.length;
    const gains = t.ctx.gains.length;
    t.player.setTrack(2);
    t.player.setTrack(2);
    expect(t.ctx.gains.length).toBe(gains);
    expect(t.ctx.oscillators.length).toBe(oscillators);
    expect(t.timers.active.size).toBe(1);
  });

  it('crossfades to a new track: the old bus fades out, the new one starts after now, one timer', () => {
    t.player.setTrack(0);
    t.run(0.775); // in the middle of a bar
    const oldBus = t.ctx.gains[1]!; // [0] is the music level, [1] the first track's bus
    const mark = t.ctx.oscillators.length;
    const now = t.ctx.currentTime;
    t.player.setTrack(3);
    expect(t.player.current).toBe(3);
    expect(oldBus.gain.value).toBe(0); // told to fade to 0
    expect(t.timers.active.size).toBe(1);
    t.run(1);
    const added = t.ctx.oscillators.slice(mark);
    expect(added.length).toBeGreaterThan(0);
    for (const o of added) expect(o.start).toBeGreaterThanOrEqual(now);
    // The old tune queued nothing more after the change (its notes are in Crystal's key or its own bus).
    const oldBusUsers = added.filter((o) => o.to === oldBus);
    expect(oldBusUsers).toHaveLength(0);
    // The old bus is disconnected once the fade is over.
    t.run(1);
    expect(oldBus.connected).toBeNull();
  });

  it('stops the timer when paused or away and resumes without piling up notes', () => {
    t.player.setTrack(1);
    t.run(1);
    t.player.setPaused(true);
    expect(t.player.running).toBe(false);
    const n = t.ctx.oscillators.length;
    t.ctx.currentTime += 60; // a minute passes with the timer stopped
    t.timers.fire();
    expect(t.ctx.oscillators.length).toBe(n);
    t.player.setPaused(false);
    expect(t.player.running).toBe(true);
    const resumedAt = t.ctx.currentTime;
    const added = t.ctx.oscillators.slice(n);
    expect(added.length).toBeLessThan(8);
    for (const o of added) expect(o.start).toBeGreaterThanOrEqual(resumedAt);
    // Away (tab hidden / window blurred) works the same way; both must clear before music resumes.
    t.player.setAway(true);
    t.player.setPaused(true);
    t.player.setAway(false);
    expect(t.player.running).toBe(false);
    t.player.setPaused(false);
    expect(t.player.running).toBe(true);
    t.player.setAway(true);
    expect(t.player.running).toBe(false);
  });

  it('a track change while paused waits for the resume', () => {
    t.player.setTrack(0);
    t.player.setPaused(true);
    const n = t.ctx.oscillators.length;
    t.player.setTrack(1);
    expect(t.player.running).toBe(false);
    expect(t.ctx.oscillators.length).toBe(n);
    t.player.setPaused(false);
    expect(t.player.running).toBe(true);
  });

  it('speeds up with setTempoScale, from the next note', () => {
    const slow = setup();
    slow.player.setTrack(0);
    slow.run(4);
    const fast = setup();
    fast.player.setTrack(0);
    fast.player.setTempoScale(1.15);
    fast.run(4);
    expect(fast.ctx.oscillators.length).toBeGreaterThan(slow.ctx.oscillators.length);
  });

  it('muted keeps the scheduler running; the mute itself is the master gain', () => {
    t.player.setTrack(0);
    t.player.setMuted(true);
    expect(t.player.muted).toBe(true);
    const n = t.ctx.oscillators.length;
    t.run(1);
    expect(t.ctx.oscillators.length).toBeGreaterThan(n);
    t.player.setMuted(false);
    expect(t.player.muted).toBe(false);
  });
});

// ---------- mute through the real sound.ts ----------

describe('mute (sound.ts master gain)', () => {
  it('muted: master gain 0, no effect is played; unmuted: both are back', () => {
    const ctx = new StubContext();
    // One shared stub for the whole module: `unlockAudio` creates the context only once.
    (globalThis as Record<string, unknown>).AudioContext = function () {
      return ctx;
    };
    unlockAudio();
    const master = ctx.gains[0]!;
    expect(master.connected).toBe(ctx.destination);
    expect(master.gain.value).toBe(1);

    const host: Host = {
      audio: () => ctx as unknown as BaseAudioContext,
      output: () => master as unknown as AudioNode,
      setMuted: setMasterMuted,
      isMuted: isMasterMuted,
    };
    const timers = new FakeTimers();
    const player = new MusicPlayer(host, timers);
    player.setTrack(0);
    // Music goes through the master gain: its level node is connected to it.
    expect(ctx.gains.some((g) => g.connected === master)).toBe(true);

    player.setMuted(true);
    expect(master.gain.value).toBe(0);
    const before = ctx.oscillators.length;
    play('bumper');
    expect(ctx.oscillators.length).toBe(before); // no sound effect is even started
    for (let i = 0; i < 20; i++) {
      ctx.currentTime += TICK_MS / 1000;
      timers.fire();
    }
    expect(ctx.oscillators.length).toBeGreaterThan(before); // but the scheduler kept time

    player.setMuted(false);
    expect(master.gain.value).toBe(1);
    const unmuted = ctx.oscillators.length;
    play('bumper');
    expect(ctx.oscillators.length).toBeGreaterThan(unmuted);
    // Effects reach the master gain, not the destination.
    expect(ctx.gains[ctx.gains.length - 1]!.connected).toBe(master);
  });
});
