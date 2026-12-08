import type { GameEvent } from './world';

/** One note: start Hz, end Hz (a glide if different), start offset s, duration s, waveform, volume 0..1. */
export type Note = [number, number, number, number, OscillatorType, number];

// Note frequencies (Hz).
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;
const D6 = 1174.66;
const E6 = 1318.51;
const G6 = 1567.98;
const C7 = 2093;
const E7 = 2637;

const note = (hz: number, at: number, dur: number, type: OscillatorType = 'sine', volume = 1, to = hz): Note => [
  hz,
  to,
  at,
  dur,
  type,
  volume,
];

/** Plays `notes` one after another, `step` seconds apart. */
const arpeggio = (notes: number[], step: number, dur: number, type: OscillatorType = 'triangle', volume = 1) =>
  notes.map((hz, i) => note(hz, i * step, dur, type, volume));

/** A combo chime: two quick notes a fifth apart, a whole tone higher for every combo step. */
function comboNotes(step: number): Note[] {
  const base = C6 * 2 ** ((2 * (step - 2)) / 12);
  return [note(base, 0, 0.08, 'triangle', 0.9), note(base * 1.5, 0.06, 0.14, 'sine', 0.8)];
}

/**
 * Cute chimes and jingles, built from short notes. A `Partial` record: an event without an entry
 * here is silent (see `SOUNDS`), so a new `GameEvent` never breaks the build of another branch.
 */
const DEFINED: Partial<Record<GameEvent, Note[]>> = {
  bumper: [note(C6, 0, 0.07, 'triangle'), note(E6, 0.035, 0.1, 'sine', 0.8)],
  slingshot: [note(660, 0, 0.06, 'triangle', 0.8, 880)],
  target: [note(G6, 0, 0.09, 'sine'), note(C7, 0.05, 0.12, 'sine', 0.7)],
  bank: arpeggio([C6, E6, G6, C7], 0.07, 0.14, 'triangle'),
  rollover: [note(C7, 0, 0.06, 'sine', 0.7), note(E7, 0.04, 0.1, 'sine', 0.6)],
  paddle: [note(240, 0, 0.045, 'sine', 0.6, 190)],
  drain: [note(G5, 0, 0.18, 'triangle', 0.9, 740), note(E5, 0.18, 0.18, 'triangle', 0.9, 620), note(C5, 0.36, 0.45, 'triangle', 0.9, 400)],
  ballSaved: arpeggio([E5, G5, C6, E6], 0.07, 0.14, 'triangle', 0.9),
  fire: [note(800, 0, 0.25, 'sine', 0.8, 2400), note(E7, 0.12, 0.08, 'sine', 0.5), note(C7, 0.18, 0.1, 'sine', 0.5)],
  launch: [note(300, 0, 0.2, 'triangle', 0.8, 900)],
  doorOpen: [...arpeggio([C5, E5, G5, C6, E6, G6, C7], 0.06, 0.2, 'triangle'), note(C7, 0.42, 0.5, 'sine', 0.6)],
  levelUp: [
    ...arpeggio([G5, C6, E6], 0.12, 0.14, 'square', 0.45),
    note(G6, 0.36, 0.45, 'square', 0.45),
    note(C6, 0.36, 0.45, 'triangle', 0.7),
    note(E6, 0.36, 0.45, 'triangle', 0.5),
  ],
  victory: [
    ...arpeggio([C5, E5, G5, C6], 0.15, 0.18, 'square', 0.4),
    ...arpeggio([A5, D6, E6, G6], 0.15, 0.18, 'square', 0.4).map((n): Note => [n[0], n[1], n[2] + 0.6, n[3], n[4], n[5]]),
    note(C7, 1.2, 0.9, 'square', 0.4),
    note(E6, 1.2, 0.9, 'triangle', 0.7),
    note(G6, 1.2, 0.9, 'triangle', 0.5),
    ...arpeggio([C7, E7, C7, E7], 0.08, 0.08, 'sine', 0.4).map((n): Note => [n[0], n[1], n[2] + 1.3, n[3], n[4], n[5]]),
  ],
  rampEnter: [note(C5, 0, 0.45, 'triangle', 0.7, C6), note(G5, 0.05, 0.4, 'sine', 0.4, G6)],
  ramp: [...arpeggio([G5, C6, E6], 0.07, 0.12, 'square', 0.4), note(G6, 0.21, 0.3, 'triangle', 0.8), note(C7, 0.21, 0.3, 'sine', 0.5)],
  spinner: [note(2400, 0, 0.025, 'triangle', 0.3, 1800)],
  saucer: [note(620, 0, 0.16, 'sine', 0.8, 160), note(300, 0.2, 0.06, 'triangle', 0.9, 900)],
  mover: [note(E6, 0, 0.12, 'sine', 0.8), note(G6, 0.06, 0.12, 'sine', 0.7), note(C7, 0.12, 0.2, 'sine', 0.6)],
  multiballStart: [...arpeggio([C5, E5, G5, C6, E6, G6], 0.065, 0.16, 'square', 0.4), note(C7, 0.39, 0.4, 'triangle', 0.8, E7)],
  multiballEnd: [note(G6, 0, 0.3, 'sine', 0.5, E6), note(E6, 0.16, 0.3, 'sine', 0.45, C6), note(C6, 0.32, 0.5, 'sine', 0.4, G5)],
  skillShot: [...arpeggio([G5, C6, E6, G6, C7], 0.05, 0.12, 'triangle', 0.9), note(E7, 0.25, 0.3, 'sine', 0.6)],
  combo2: comboNotes(2),
  combo3: comboNotes(3),
  combo4: comboNotes(4),
  combo5: comboNotes(5),
  bonusTick: [note(E6, 0, 0.04, 'square', 0.35)],
  bonusDone: [note(C6, 0, 0.12, 'triangle', 0.8), note(G6, 0.08, 0.2, 'triangle', 0.7), note(C7, 0.16, 0.3, 'sine', 0.6)],
  missionProgress: [note(A5, 0, 0.06, 'sine', 0.5), note(D6, 0.05, 0.09, 'sine', 0.45)],
  missionDone: [...arpeggio([E5, A5, D6, G6], 0.08, 0.16, 'triangle', 0.85), note(D6, 0.32, 0.4, 'sine', 0.6), note(G6, 0.32, 0.4, 'sine', 0.4)],
  missionSetDone: [...arpeggio([C5, G5, C6, E6, G6, C7], 0.09, 0.18, 'triangle', 0.85), note(E7, 0.54, 0.5, 'sine', 0.5)],
  // Pony specials (issue 3b): short and quieter than the table's own hits.
  butterfly: [note(E7, 0, 0.05, 'sine', 0.4), note(C7, 0.04, 0.05, 'sine', 0.35), note(E7, 0.08, 0.08, 'sine', 0.3)],
  appleDrop: [note(900, 0, 0.12, 'sine', 0.35, 500)],
  appleCatch: [note(240, 0, 0.06, 'triangle', 0.5, 160), ...arpeggio([C6, E6, G6], 0.05, 0.1, 'sine', 0.45)],
  balloon: [note(C5, 0, 0.5, 'sine', 0.4, C6)],
  prism: [...arpeggio([E6, G6, C7, E7], 0.045, 0.12, 'sine', 0.4)],
  gust: [note(180, 0, 0.6, 'triangle', 0.18, 120)],
  magnet: [note(G5, 0, 0.28, 'sine', 0.35, G6)],
};

const SILENCE: Note[] = [];

/** The notes for every event; an event missing from the table above gets the silent default `[]`. */
export const SOUNDS: Readonly<Record<GameEvent, Note[]>> = new Proxy(DEFINED as Record<GameEvent, Note[]>, {
  get: (target, event: string) => target[event as GameEvent] ?? SILENCE,
});

/** Overall loudness of one note at full volume. */
export const VOLUME = 0.07;

let audio: AudioContext | null = null;
/** Every sound, effects and music, goes through this gain; mute sets it to 0. */
let master: GainNode | null = null;
let muted = false;

/** Browsers only allow audio after a user gesture, so call this from a keypress. */
export function unlockAudio(): void {
  // 'interactive' asks for the shortest output buffer: on Android the default can put the
  // flipper click 100 ms or more after the touch.
  if (!audio) {
    audio = new AudioContext({ latencyHint: 'interactive' });
    master = audio.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(audio.destination);
  }
  if (audio.state === 'suspended') void audio.resume();
}

/** Time from `play()` to the sound leaving the speaker, in ms (for `?perf=1`); null before audio starts. */
export function audioLatencyMs(): number | null {
  if (!audio) return null;
  return ((audio.baseLatency ?? 0) + (audio.outputLatency ?? 0)) * 1000;
}

/** The one audio context (null until the first gesture), shared with the music in `src/music.ts`. */
export function getAudio(): AudioContext | null {
  return audio;
}

/** Where all sound must be connected: the master gain (null until the first gesture). */
export function getOutput(): AudioNode | null {
  return master;
}

/** Mutes or unmutes everything (effects and music). Remembered here until the audio starts. */
export function setMasterMuted(value: boolean): void {
  muted = value;
  if (master) master.gain.value = value ? 0 : 1;
}

export function isMasterMuted(): boolean {
  return muted;
}

export function play(event: GameEvent): void {
  if (!audio || !master || muted || audio.state !== 'running') return;
  const now = audio.currentTime;
  for (const [from, to, at, duration, type, volume] of SOUNDS[event]) {
    const start = now + at;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    // Short attack so notes don't click, then a bell-like decay.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(VOLUME * volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }
}
