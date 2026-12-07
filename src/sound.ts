import type { GameEvent } from './world';

/** [start Hz, end Hz, seconds, waveform] */
const SOUNDS: Record<GameEvent, [number, number, number, OscillatorType]> = {
  bumper: [520, 880, 0.09, 'square'],
  slingshot: [300, 460, 0.06, 'square'],
  target: [740, 740, 0.1, 'triangle'],
  bank: [520, 1560, 0.45, 'triangle'],
  rollover: [980, 1320, 0.12, 'sine'],
  paddle: [130, 90, 0.05, 'triangle'],
  drain: [330, 60, 0.6, 'sawtooth'],
  fire: [1200, 180, 0.22, 'sawtooth'],
  launch: [180, 520, 0.18, 'triangle'],
  // Placeholders until the pony jingles (Phase 5).
  doorOpen: [440, 1760, 0.6, 'triangle'],
  levelUp: [330, 1320, 0.8, 'sine'],
  victory: [262, 2093, 1.4, 'triangle'],
};

let audio: AudioContext | null = null;

/** Browsers only allow audio after a user gesture, so call this from a keypress. */
export function unlockAudio(): void {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
}

export function play(event: GameEvent): void {
  if (!audio || audio.state !== 'running') return;
  const [from, to, duration, type] = SOUNDS[event];
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(to, now + duration);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + duration);
}
