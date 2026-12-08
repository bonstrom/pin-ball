#!/usr/bin/env node
/**
 * Renders every tune of `src/music.ts` offline (OfflineAudioContext in headless Chromium, through
 * the real `advance` / `playNote` code) and prints its peak level, RMS, and the largest jump between
 * neighbouring samples, inside the tune and across the loop join. Nobody has to listen to know a
 * tune does not clip or click. Optionally writes the renders as .wav files to listen to later.
 *
 *   node scripts/render-tunes.mjs                 # report only
 *   node scripts/render-tunes.mjs --wav <folder>  # also write one .wav per tune
 *
 * Uses the Chromium that Playwright keeps in ~/.cache/ms-playwright (set PERF_CHROMIUM to use another).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { chromium } from 'playwright-core';

function findChromium() {
  if (process.env.PERF_CHROMIUM) return process.env.PERF_CHROMIUM;
  const root = join(homedir(), '.cache', 'ms-playwright');
  const shells = existsSync(root) ? readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort() : [];
  for (const shell of shells.reverse()) {
    for (const sub of readdirSync(join(root, shell))) {
      const bin = join(root, shell, sub, 'chrome-headless-shell');
      if (existsSync(bin)) return bin;
    }
  }
  throw new Error(`No chrome-headless-shell in ${root}; set PERF_CHROMIUM to a Chromium binary.`);
}

const wavIndex = process.argv.indexOf('--wav');
const wavDir = wavIndex >= 0 ? process.argv[wavIndex + 1] : null;

// Bundle src/music.ts into one script the page can load.
const outDir = join(process.cwd(), 'node_modules', '.cache', 'render-tunes');
await build({
  logLevel: 'error',
  configFile: false,
  build: { outDir, emptyOutDir: true, lib: { entry: 'src/music.ts', formats: ['iife'], name: 'MusicLib', fileName: () => 'music.js' } },
});
const bundle = readFileSync(join(outDir, 'music.js'), 'utf8');

const browser = await chromium.launch({ executablePath: findChromium() });
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ content: bundle });

const results = await page.evaluate(async (wantWav) => {
  const M = window.MusicLib;
  const RATE = 44100;
  const out = [];
  const toBase64 = (floats) => {
    const bytes = new Uint8Array(Int16Array.from(floats, (v) => Math.round(Math.max(-1, Math.min(1, v * 8)) * 32767)).buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  };
  for (const tune of M.TUNES) {
    const loopSeconds = (M.loopBeats(tune) * 60) / tune.bpm;
    // Two loops, plus room for the release tail.
    const length = Math.ceil((2 * loopSeconds + 1) * RATE);
    const ctx = new OfflineAudioContext(1, length, RATE);
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const level = ctx.createGain();
    level.gain.value = M.MUSIC_LEVEL;
    level.connect(master);
    const cursor = M.newCursor(tune, 0.05);
    const queue = [];
    for (let now = 0; now < 2 * loopSeconds + 0.1; now += 0.05) {
      queue.length = 0;
      M.advance(cursor, now, M.LOOKAHEAD, queue);
      for (const s of queue) M.playNote(ctx, level, s, tune.instrument);
    }
    const buffer = await ctx.startRendering();
    const data = buffer.getChannelData(0);
    let peak = 0;
    let sum = 0;
    let maxStep = 0;
    let maxStepAtJoin = 0;
    const join = Math.round((0.05 + loopSeconds) * RATE);
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i]);
      peak = Math.max(peak, v);
      sum += data[i] * data[i];
      if (i > 0) {
        const step = Math.abs(data[i] - data[i - 1]);
        if (Math.abs(i - join) <= 220) maxStepAtJoin = Math.max(maxStepAtJoin, step);
        else maxStep = Math.max(maxStep, step);
      }
    }
    out.push({
      name: tune.name,
      seconds: +loopSeconds.toFixed(1),
      peak,
      rms: Math.sqrt(sum / data.length),
      maxStep,
      maxStepAtJoin,
      // Two loops as 16-bit PCM (amplified 8x), base64, to write a wav.
      pcm: wantWav ? toBase64(data.subarray(0, Math.round((0.05 + loopSeconds * 2) * RATE))) : '',
    });
  }
  return { results: out, volume: M.MUSIC_LEVEL * 3 };
}, Boolean(wavDir));

console.log(`Sound-effect note peak (VOLUME): ${results.volume.toFixed(3)}; full scale is 1.000\n`);
console.log('tune       loop s   peak    rms     max step   max step at join');
let failed = false;
for (const r of results.results) {
  console.log(
    `${r.name.padEnd(10)} ${String(r.seconds).padStart(6)}  ${r.peak.toFixed(4)}  ${r.rms.toFixed(4)}  ${r.maxStep.toFixed(4)}     ${r.maxStepAtJoin.toFixed(4)}        `,
  );
  // Peak: no clipping and about half a sound effect at most; the join: no jump bigger than inside the tune.
  if (r.peak >= results.volume * 0.55 || r.maxStepAtJoin > r.maxStep) failed = true;
  if (wavDir) {
    mkdirSync(wavDir, { recursive: true });
    const samples = Buffer.from(r.pcm, 'base64');
    const pcm = Buffer.alloc(44 + samples.length);
    pcm.write('RIFF', 0);
    pcm.writeUInt32LE(36 + samples.length, 4);
    pcm.write('WAVEfmt ', 8);
    pcm.writeUInt32LE(16, 16);
    pcm.writeUInt16LE(1, 20);
    pcm.writeUInt16LE(1, 22);
    pcm.writeUInt32LE(44100, 24);
    pcm.writeUInt32LE(88200, 28);
    pcm.writeUInt16LE(2, 32);
    pcm.writeUInt16LE(16, 34);
    pcm.write('data', 36);
    pcm.writeUInt32LE(samples.length, 40);
    samples.copy(pcm, 44);
    writeFileSync(join(wavDir, `${r.name.toLowerCase()}.wav`), pcm);
  }
}
if (wavDir) console.log(`\nWrote .wav files (amplified 8x so they are audible at normal volume) to ${wavDir}`);
await browser.close();
process.exit(failed ? 1 : 0);
