/**
 * Background music: one gentle looping tune per pony, made in code (no audio files).
 *
 * A tune is data (`Tune`). `compile` flattens it to a sorted list of notes, and `advance` is a pure
 * function of a `Cursor` and the clock: given `now` it says which notes to queue in the next
 * `LOOKAHEAD` seconds. `MusicPlayer` runs it from a timer (not from the game loop) and plays the
 * notes through the one `AudioContext` of `src/sound.ts`, behind the master gain, so mute silences
 * music and effects together.
 */
import { getAudio, getOutput, isMasterMuted, setMasterMuted, VOLUME } from './sound';

// ---------- tunes ----------

/** `[step, hz, length]`: the note starts `step` beats from the start of the loop and lasts `length` beats. */
export type TuneNote = [number, number, number];

export interface Instrument {
  lead: OscillatorType;
  bass: OscillatorType;
  /** Share of a note's volume left at its end: small = plucked, bell-like; large = held. */
  decay: number;
}

export interface Tune {
  name: string;
  /** The key: every note belongs to it (or is listed in `accidentals`). */
  key: { tonic: string; mode: 'major' | 'minor' };
  /** Intended notes outside the key, as pitch-class names (e.g. 'F#'). Empty for all six tunes. */
  accidentals: string[];
  /** Beats per minute; every tune is in 4/4, a beat is a quarter note. */
  bpm: number;
  bars: number;
  melody: TuneNote[];
  bass: TuneNote[];
  instrument: Instrument;
}

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The pitch-class number (0..11) of a note name such as 'C', 'F#' or 'Bb'. */
export function pitchClass(name: string): number {
  let pc = SEMITONES[name[0]!]!;
  for (const ch of name.slice(1)) pc += ch === '#' ? 1 : ch === 'b' ? -1 : 0;
  return (pc + 12) % 12;
}

/** Frequency of a note name with octave, e.g. 'A4' = 440 Hz, 'Bb4', 'F#5'. */
export function noteHz(name: string): number {
  const octave = Number(name.slice(-1));
  const midi = 12 * (octave + 1) + pitchClass(name.slice(0, -1));
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Scale degrees (semitones from the tonic). */
export const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] } as const;

/** Writes notes as text: `'E5:1 G5:0.5 r:0.5'` (name:beats, `r` is a rest), one bar or more. */
function seq(...bars: string[]): TuneNote[] {
  const notes: TuneNote[] = [];
  let step = 0;
  for (const token of bars.join(' ').split(/\s+/)) {
    const [name, beats] = token.split(':') as [string, string];
    const length = Number(beats);
    if (name !== 'r') notes.push([step, noteHz(name), length]);
    step += length;
  }
  return notes;
}

/** A bass bar: root and fifth, "oom-pah" (quarter notes). */
const pump = (root: string, fifth: string) => `${root}:1 ${fifth}:1 ${root}:1 ${fifth}:1`;
/** A bass bar: root and fifth, bouncing on the off-beats. */
const bounce = (root: string, fifth: string) => `${root}:1 r:0.5 ${fifth}:0.5 ${root}:1 ${fifth}:1`;
/** A bass bar: driving eighth notes. */
const drive = (root: string, fifth: string) =>
  `${root}:0.5 ${root}:0.5 ${fifth}:0.5 ${root}:0.5 ${root}:0.5 ${root}:0.5 ${fifth}:0.5 ${root}:0.5`;
/** A bass bar: root, then fifth (half notes). */
const slow = (root: string, fifth: string) => `${root}:2 ${fifth}:2`;

/** Buttercup: light and simple, C major, a music box. */
const BUTTERCUP: Tune = {
  name: 'Buttercup',
  key: { tonic: 'C', mode: 'major' },
  accidentals: [],
  bpm: 92,
  bars: 8,
  melody: seq(
    'E5:1 G5:1 E5:1 C5:1', // C
    'D5:1 G5:1 B4:1 D5:1', // G
    'C5:1 E5:1 A4:1 C5:1', // Am
    'A4:1 C5:1 F5:2', // F
    'E5:1 G5:1 C6:2', // C
    'B5:1 G5:1 D5:2', // G
    'A5:1 F5:1 C5:1 A4:1', // F
    'E5:1 D5:1 C5:2', // C
  ),
  bass: seq(slow('C3', 'G3'), slow('G3', 'D3'), slow('A3', 'E3'), slow('F3', 'C3'), slow('C3', 'G3'), slow('G3', 'D3'), slow('F3', 'C3'), 'C3:4'),
  instrument: { lead: 'triangle', bass: 'sine', decay: 0.15 },
};

/** Cider: folksy, G major, a dotted two-step. */
const CIDER: Tune = {
  name: 'Cider',
  key: { tonic: 'G', mode: 'major' },
  accidentals: [],
  bpm: 108,
  bars: 8,
  melody: seq(
    'B4:1.5 D5:0.5 G5:1 D5:1', // G
    'E5:1.5 G5:0.5 C6:1 G5:1', // C
    'B5:1.5 A5:0.5 G5:1 D5:1', // G
    'F#5:1.5 A5:0.5 D5:2', // D
    'G5:1.5 B5:0.5 C6:1 B5:1', // G
    'C6:1.5 G5:0.5 E5:2', // C
    'D5:1 F#5:1 A5:1 F#5:1', // D
    'B4:1 D5:1 G5:2', // G
  ),
  bass: seq(pump('G3', 'D3'), pump('C3', 'G3'), pump('G3', 'D3'), pump('D3', 'A3'), pump('G3', 'D3'), pump('C3', 'G3'), pump('D3', 'A3'), pump('G3', 'D3')),
  instrument: { lead: 'triangle', bass: 'triangle', decay: 0.1 },
};

/** Confetti: bouncy, F major, short notes with gaps. */
const CONFETTI: Tune = {
  name: 'Confetti',
  key: { tonic: 'F', mode: 'major' },
  accidentals: [],
  bpm: 124,
  bars: 8,
  melody: seq(
    'A5:0.5 r:0.5 C6:0.5 r:0.5 A5:0.5 F5:0.5 A5:1', // F
    'D5:0.5 r:0.5 Bb4:0.5 r:0.5 D5:0.5 F5:0.5 D5:1', // Bb
    'C5:0.5 r:0.5 F5:0.5 r:0.5 A5:0.5 F5:0.5 C6:1', // F
    'G5:0.5 r:0.5 E5:0.5 r:0.5 G5:0.5 E5:0.5 C5:1', // C
    'A5:0.5 A5:0.5 C6:0.5 r:0.5 A5:0.5 F5:0.5 A5:1', // F
    'Bb5:0.5 r:0.5 D5:0.5 r:0.5 F5:0.5 D5:0.5 Bb4:1', // Bb
    'E5:0.5 G5:0.5 C6:0.5 G5:0.5 E5:0.5 G5:0.5 E5:1', // C
    'A5:0.5 F5:0.5 C5:0.5 r:0.5 F5:2', // F
  ),
  bass: seq(bounce('F3', 'C3'), bounce('Bb2', 'F3'), bounce('F3', 'C3'), bounce('C3', 'G3'), bounce('F3', 'C3'), bounce('Bb2', 'F3'), bounce('C3', 'G3'), 'F3:2 C3:1 F3:1'),
  instrument: { lead: 'square', bass: 'triangle', decay: 0.05 },
};

/** Crystal: elegant, D major, flowing broken chords on a bell. */
const CRYSTAL: Tune = {
  name: 'Crystal',
  key: { tonic: 'D', mode: 'major' },
  accidentals: [],
  bpm: 84,
  bars: 8,
  melody: seq(
    'D5:0.5 F#5:0.5 A5:0.5 F#5:0.5 D5:0.5 F#5:0.5 A5:1', // D
    'B4:0.5 D5:0.5 F#5:0.5 D5:0.5 B4:0.5 D5:0.5 F#5:1', // Bm
    'G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 B4:0.5 D5:1', // G
    'A4:0.5 C#5:0.5 E5:0.5 C#5:0.5 A4:0.5 C#5:0.5 E5:1', // A
    'F#5:0.5 A5:0.5 B5:0.5 A5:0.5 F#5:0.5 E5:0.5 D5:1', // D
    'D5:0.5 F#5:0.5 B5:0.5 F#5:0.5 D5:0.5 F#5:0.5 B4:1', // Bm
    'E5:0.5 A5:0.5 G5:0.5 E5:0.5 C#5:0.5 E5:0.5 A4:1', // A
    'F#5:1 A5:1 D5:2', // D
  ),
  bass: seq(slow('D3', 'A3'), slow('B2', 'F#3'), slow('G3', 'D3'), slow('A3', 'E3'), slow('D3', 'A3'), slow('B2', 'F#3'), slow('A2', 'E3'), 'D3:4'),
  instrument: { lead: 'sine', bass: 'sine', decay: 0.25 },
};

/** Gale: fast and driving, E minor, running eighth notes. */
const GALE: Tune = {
  name: 'Gale',
  key: { tonic: 'E', mode: 'minor' },
  accidentals: [],
  bpm: 144,
  bars: 8,
  melody: seq(
    'E5:0.5 G5:0.5 B5:0.5 G5:0.5 E5:0.5 G5:0.5 B5:1', // Em
    'C5:0.5 E5:0.5 G5:0.5 E5:0.5 C5:0.5 E5:0.5 G5:1', // C
    'D5:0.5 G5:0.5 B5:0.5 G5:0.5 D5:0.5 G5:0.5 B5:1', // G
    'D5:0.5 F#5:0.5 A5:0.5 F#5:0.5 D5:0.5 F#5:0.5 A5:1', // D
    'B5:0.5 A5:0.5 G5:0.5 F#5:0.5 E5:0.5 F#5:0.5 G5:1', // Em
    'G5:0.5 E5:0.5 C5:0.5 E5:0.5 G5:0.5 A5:0.5 G5:1', // C
    'A5:0.5 F#5:0.5 D5:0.5 F#5:0.5 A5:0.5 B5:0.5 A5:1', // D
    'G5:1 E5:1 B4:0.5 E5:0.5 E5:1', // Em
  ),
  bass: seq(drive('E3', 'B3'), drive('C3', 'G3'), drive('G3', 'D3'), drive('D3', 'A3'), drive('E3', 'B3'), drive('C3', 'G3'), drive('D3', 'A3'), 'E3:2 B3:1 E3:1'),
  instrument: { lead: 'square', bass: 'triangle', decay: 0.1 },
};

/** Nova: grand and broad, B-flat major, long notes. */
const NOVA: Tune = {
  name: 'Nova',
  key: { tonic: 'Bb', mode: 'major' },
  accidentals: [],
  bpm: 72,
  bars: 8,
  melody: seq(
    'Bb4:1 D5:1 F5:2', // Bb
    'G5:2 Bb5:2', // Eb
    'A5:1 C6:1 A5:1 F5:1', // F
    'Bb5:3 F5:1', // Bb
    'D5:1 G5:1 Bb5:2', // Gm
    'Eb5:1 G5:1 Bb5:1 G5:1', // Eb
    'C5:1 F5:1 A5:1 C6:1', // F
    'F5:1 D5:1 Bb4:2', // Bb
  ),
  bass: seq(slow('Bb2', 'F3'), slow('Eb3', 'Bb2'), slow('F3', 'C3'), slow('Bb2', 'F3'), slow('G3', 'D3'), slow('Eb3', 'Bb2'), slow('F3', 'C3'), 'Bb2:4'),
  instrument: { lead: 'triangle', bass: 'sine', decay: 0.6 },
};

/** One tune per level, in level order. */
export const TUNES: readonly Tune[] = [BUTTERCUP, CIDER, CONFETTI, CRYSTAL, GALE, NOVA];

export const BEATS_PER_BAR = 4;
export const loopBeats = (tune: Tune) => tune.bars * BEATS_PER_BAR;

// ---------- note shape ----------

/** Level of the music: about a third of one sound-effect note. */
export const MUSIC_LEVEL = VOLUME / 3;
/** Relative volume of the lead and of the bass inside a tune. */
export const VOICE_VOLUME = [0.7, 0.5] as const;
/** Seconds of fade-in at the start of a note, and of fade-out after its end (no clicks). */
export const ATTACK = 0.015;
export const RELEASE = 0.05;

/**
 * The gain of a note `t` seconds after it started (0..1 of its volume): a short rise, an
 * exponential decay down to `decay` at the end of the note (`dur` s), then a short fade to 0.
 * The audio nodes are automated with the same shape.
 */
export function envelope(t: number, dur: number, decay: number): number {
  if (t <= 0) return 0;
  if (t < ATTACK) return t / ATTACK;
  if (t <= dur) return decay ** ((t - ATTACK) / (dur - ATTACK));
  if (t < dur + RELEASE) return decay * (1 - (t - dur) / RELEASE);
  return 0;
}

// ---------- the scheduler as a pure function of time ----------

/** A tune flattened to one list sorted by start. */
export interface CompiledNote {
  /** Beats from the loop start. */
  beat: number;
  /** Beats long. */
  length: number;
  hz: number;
  /** 0 = lead, 1 = bass. */
  voice: 0 | 1;
}

const compiled = new WeakMap<Tune, CompiledNote[]>();

export function compile(tune: Tune): CompiledNote[] {
  let notes = compiled.get(tune);
  if (!notes) {
    notes = [
      ...tune.melody.map(([beat, hz, length]): CompiledNote => ({ beat, hz, length, voice: 0 })),
      ...tune.bass.map(([beat, hz, length]): CompiledNote => ({ beat, hz, length, voice: 1 })),
    ].sort((a, b) => a.beat - b.beat || a.voice - b.voice);
    compiled.set(tune, notes);
  }
  return notes;
}

/** Where a tune is: which note comes next, and how beats map to audio time. */
export interface Cursor {
  tune: Tune;
  notes: CompiledNote[];
  /** Audio time at which absolute beat `anchorBeat` sounds. */
  anchorTime: number;
  anchorBeat: number;
  /** 1 = the tune's own tempo. */
  scale: number;
  /** The next note to queue: `notes[index]` of loop number `loop`. */
  loop: number;
  index: number;
}

/** A note to queue: when it starts (audio time), how long it lasts, what it plays. */
export interface Scheduled {
  time: number;
  duration: number;
  note: CompiledNote;
}

export function newCursor(tune: Tune, startTime: number, scale = 1): Cursor {
  return { tune, notes: compile(tune), anchorTime: startTime, anchorBeat: 0, scale, loop: 0, index: 0 };
}

const secondsPerBeat = (c: Cursor) => 60 / (c.tune.bpm * c.scale);
const nextBeat = (c: Cursor) => c.loop * loopBeats(c.tune) + c.notes[c.index]!.beat;
const timeOfBeat = (c: Cursor, beat: number) => c.anchorTime + (beat - c.anchorBeat) * secondsPerBeat(c);

/** Audio time at which the next unqueued note starts. */
export function nextTime(c: Cursor): number {
  return timeOfBeat(c, nextBeat(c));
}

/**
 * Pushes onto `out` every note not queued yet that starts before `now + ahead`, and moves the
 * cursor past them. A note that should already have started (the timer was starved) is skipped,
 * never queued in the past. The loop is seamless: loop n + 1 starts exactly one loop after loop n
 * on the same beat grid.
 */
export function advance(c: Cursor, now: number, ahead: number, out: Scheduled[]): void {
  const total = loopBeats(c.tune);
  // A long gap: jump to the loop that is playing now instead of walking through the old ones.
  const beatNow = c.anchorBeat + (now - c.anchorTime) / secondsPerBeat(c);
  const loopNow = Math.floor(beatNow / total);
  if (loopNow > c.loop) {
    c.loop = loopNow;
    c.index = 0;
  }
  for (;;) {
    const note = c.notes[c.index]!;
    const time = timeOfBeat(c, c.loop * total + note.beat);
    if (time >= now + ahead) return;
    if (time >= now) out.push({ time, duration: note.length * secondsPerBeat(c), note });
    if (++c.index === c.notes.length) {
      c.index = 0;
      c.loop++;
    }
  }
}

/** Changes the tempo from the next unqueued note on; notes already queued keep their times. */
export function rescale(c: Cursor, scale: number): void {
  if (scale === c.scale) return;
  const beat = nextBeat(c);
  const time = timeOfBeat(c, beat);
  c.anchorBeat = beat;
  c.anchorTime = time;
  c.scale = scale;
}

/** Carries on from the next unqueued note, starting at audio time `at` (after a pause or a gap). */
export function resume(c: Cursor, at: number): void {
  c.anchorBeat = nextBeat(c);
  c.anchorTime = at;
}

// ---------- playing ----------

/**
 * Queues one note on `ctx`, into `dest`. Works on a realtime or an offline context, which is how
 * `scripts/render-tunes.mjs` checks the real sound.
 */
export function playNote(ctx: BaseAudioContext, dest: AudioNode, s: Scheduled, instrument: Instrument): void {
  const { time, duration, note } = s;
  const volume = VOICE_VOLUME[note.voice];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = note.voice === 0 ? instrument.lead : instrument.bass;
  osc.frequency.value = note.hz;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(volume, time + ATTACK);
  gain.gain.exponentialRampToValueAtTime(volume * instrument.decay, time + duration);
  gain.gain.linearRampToValueAtTime(0, time + duration + RELEASE);
  osc.connect(gain).connect(dest);
  osc.start(time);
  osc.stop(time + duration + RELEASE + 0.01);
}

/** Seconds of notes queued ahead of the clock, and how often the timer looks. */
export const LOOKAHEAD = 0.2;
export const TICK_MS = 50;
/** A new track (or a resume) starts this long after it is asked for. */
const START_DELAY = 0.05;
/** Crossfades last about this many seconds. */
export const FADE = 0.6;
/** Time constant giving a fade of about `FADE` s (a target is reached to 2% after 4 constants). */
const FADE_TC = FADE / 4;
/** The music level while the game is paused (a share of normal). */
export const PAUSED_LEVEL = 0.15;

export interface Host {
  audio(): BaseAudioContext | null;
  output(): AudioNode | null;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
}

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: Timers = {
  set: (fn, ms) => setInterval(fn, ms),
  clear: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

const realHost: Host = {
  audio: getAudio,
  output: getOutput,
  setMuted: setMasterMuted,
  isMuted: isMasterMuted,
};

interface Voice {
  cursor: Cursor;
  bus: GainNode;
}

/**
 * Plays the tune of the current level. Everything is driven by `tick` from a timer that runs only
 * while the music is active: not paused, the tab visible and the window focused. Calls are cheap
 * and safe to repeat every frame (`setTrack` with the same track does nothing).
 */
export class MusicPlayer {
  private track = -1;
  private voice: Voice | null = null;
  private fading: { bus: GainNode; until: number }[] = [];
  private level: GainNode | null = null;
  private timer: unknown = null;
  private paused = false;
  private away = false;
  private scale = 1;
  private readonly queue: Scheduled[] = [];

  constructor(
    private readonly host: Host = realHost,
    private readonly timers: Timers = realTimers,
  ) {}

  get muted(): boolean {
    return this.host.isMuted();
  }

  /** The track playing (a level index), or -1. */
  get current(): number {
    return this.track;
  }

  /** The scheduler's timer is running. */
  get running(): boolean {
    return this.timer !== null;
  }

  /** Plays the tune of `level` (crossfading from the last one); -1 stops the music. Safe to call every frame. */
  setTrack(level: number): void {
    if (level === this.track && (level < 0 || this.voice)) return;
    if (level < 0) {
      this.stop();
      return;
    }
    const tune = TUNES[level];
    const ctx = this.host.audio();
    const out = this.host.output();
    // The first gesture has not unlocked audio yet: the caller asks again on the next frame.
    if (!tune || !ctx || !out) return;
    const now = ctx.currentTime;
    this.fadeOut(now);
    this.level ??= this.makeLevel(ctx, out);
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.gain.setTargetAtTime(1, now, FADE_TC);
    bus.connect(this.level);
    this.voice = { cursor: newCursor(tune, now + START_DELAY, this.scale), bus };
    this.track = level;
    this.refresh();
  }

  /** The game is paused: the music drops to a low level and the scheduler stops. */
  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    this.refresh();
  }

  /** The tab is hidden or the window lost focus: the scheduler stops and the music goes quiet. */
  setAway(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    this.refresh();
  }

  /** 1 = normal tempo; 1.15 while a multiball is on. Takes effect from the next unqueued note. */
  setTempoScale(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    if (this.voice) rescale(this.voice.cursor, scale);
  }

  /** Mutes or unmutes music and sound effects. The scheduler keeps its time while muted. */
  setMuted(muted: boolean): void {
    this.host.setMuted(muted);
  }

  /** Looks at the clock and queues the notes of the next `LOOKAHEAD` seconds. Runs from the timer. */
  tick(): void {
    const ctx = this.host.audio();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.fading.length > 0) this.dropFinished(now);
    const voice = this.voice;
    if (!voice) return;
    this.queue.length = 0;
    advance(voice.cursor, now, LOOKAHEAD, this.queue);
    for (const s of this.queue) playNote(ctx, voice.bus, s, voice.cursor.tune.instrument);
  }

  private get active(): boolean {
    return !this.paused && !this.away;
  }

  private makeLevel(ctx: BaseAudioContext, out: AudioNode): GainNode {
    const level = ctx.createGain();
    level.gain.value = MUSIC_LEVEL;
    level.connect(out);
    return level;
  }

  /** Brings the timer and the level in line with `paused` / `away`. */
  private refresh(): void {
    const ctx = this.host.audio();
    const voice = this.voice;
    if (!ctx || !voice || !this.level) return;
    const now = ctx.currentTime;
    this.level.gain.setTargetAtTime(MUSIC_LEVEL * (this.active ? 1 : this.away ? 0 : PAUSED_LEVEL), now, 0.08);
    if (!this.active) {
      this.stopTimer();
      return;
    }
    if (this.timer === null) {
      // Carry on with the next unqueued note, not with the notes that "should" have played meanwhile.
      resume(voice.cursor, now + START_DELAY);
      this.timer = this.timers.set(() => this.tick(), TICK_MS);
      this.tick();
    }
  }

  private fadeOut(now: number): void {
    const voice = this.voice;
    if (!voice) return;
    voice.bus.gain.setTargetAtTime(0, now, FADE_TC);
    this.fading.push({ bus: voice.bus, until: now + FADE + 0.2 });
    this.voice = null;
  }

  /** Disconnects faded-out buses (they are silent by then). */
  private dropFinished(now: number): void {
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i]!;
      if (f.until > now) continue;
      f.bus.disconnect();
      this.fading.splice(i, 1);
    }
  }

  private stop(): void {
    const ctx = this.host.audio();
    if (ctx) this.fadeOut(ctx.currentTime);
    this.voice = null;
    this.track = -1;
    this.stopTimer();
  }

  private stopTimer(): void {
    if (this.timer === null) return;
    this.timers.clear(this.timer);
    this.timer = null;
  }
}

// ---------- the game's player ----------

export const music = new MusicPlayer();
export const setTrack = (level: number) => music.setTrack(level);
export const setPaused = (paused: boolean) => music.setPaused(paused);
export const setAway = (away: boolean) => music.setAway(away);
export const setTempoScale = (scale: number) => music.setTempoScale(scale);
export const setMuted = (muted: boolean) => music.setMuted(muted);
export const isMuted = () => music.muted;
