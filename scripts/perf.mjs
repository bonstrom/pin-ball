#!/usr/bin/env node
/**
 * Performance bench (`npm run perf`): builds the game, serves `dist` with `vite preview`, and plays
 * each level for a while in headless Chromium with a phone viewport (412×915, device scale
 * factor 3, touch) under CPU throttling. Prints frames per second, update and draw time, input
 * delay, and how many short taps moved a flipper.
 *
 * Headless Chromium draws in software, so the numbers are for comparing before and after a
 * change, not absolute phone values. Run it with nothing else busy on the machine.
 *
 *   npm run perf                       # rates 4 and 6, levels 1-6, 20 s each
 *   npm run perf -- --json out.json    # also write the results to out.json
 *   options: --rates 4,6  --levels 1-6  --seconds 20  --no-build  --no-box-shadow
 *            --dark (plays in dark mode: the saved choice is set before the page loads; light otherwise)
 *
 * Uses the Chromium that Playwright keeps in ~/.cache/ms-playwright (no download); set
 * PERF_CHROMIUM to use another binary.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

// ---------- options ----------

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const rates = option('rates', '4,6').split(',').map(Number);
const [firstLevel, lastLevel] = option('levels', '1-6').split('-').map(Number);
const levels = [];
for (let l = firstLevel; l <= (lastLevel ?? firstLevel); l++) levels.push(l);
const seconds = Number(option('seconds', '20'));
const jsonPath = flag('json') ? option('json', 'perf-results.json') : null;

/** Flipper taps are this long, from touch start to touch end. */
const TAP_MS = 30;
const VIEW_HEIGHT = 970; // table 900 + HUD 70
const TABLE_WIDTH = 600;
const HUD = 70;
// Table points to touch (see TOUCH in src/config.ts).
const LEFT_BUTTON = { x: 85, y: 850 };
const RIGHT_BUTTON = { x: 470, y: 850 };
const PLUNGER = { x: 562, y: 860 };
/** On the start card, clear of its difficulty buttons (CARD_LAYOUT in src/card-layout.ts): starts the game. */
const START_CARD = { x: 277, y: 300 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Not up yet.
    }
    await sleep(200);
  }
  throw new Error(`vite preview did not answer at ${url}`);
}

// ---------- one run ----------

/** Plays one level at one throttling rate and returns its numbers. */
async function runLevel(context, url, rate, level) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await page.goto(url);
  if (flag('no-box-shadow')) await page.addStyleTag({ content: 'canvas { box-shadow: none !important; }' });
  await page.waitForFunction(() => 'world' in (window.__pinball ?? {}));
  const info = await page.evaluate((lvl) => {
    const { world } = window.__pinball;
    world.jumpToLevel(lvl - 1);
    // Keep the game going and the door shut, so every tap can count: no game over, and level
    // points kept at 0 so the door never opens (a ball through it would start a level change,
    // which ignores the flippers for 2 s).
    setInterval(() => {
      world.game.ballsLeft = Math.max(world.game.ballsLeft, 2);
      world.game.levelScore = 0;
      if (world.game.status === 'gameOver') world.restart();
    }, 250);
    const r = document.querySelector('#game').getBoundingClientRect();
    const canvas = document.querySelector('#game');
    return {
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      canvas: `${canvas.width}x${canvas.height}`,
      dpr: window.devicePixelRatio,
    };
  }, level);
  const at = (p) => ({
    x: info.rect.left + (p.x / TABLE_WIDTH) * info.rect.width,
    y: info.rect.top + ((p.y + HUD) / VIEW_HEIGHT) * info.rect.height,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });

  let touchId = 1;
  const touch = async (point, holdMs) => {
    const { x, y } = at(point);
    const id = touchId++;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id }] });
    await sleep(holdMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const launchIfWaiting = async () => {
    if (!(await page.evaluate(() => window.__pinball.world.ballOnPlunger))) return false;
    await touch(PLUNGER, 500 + Math.random() * 300);
    return true;
  };

  // The page opens on the start card (issue 2b): tap the card, away from its buttons, to play.
  await touch(START_CARD, TAP_MS);
  await page.waitForFunction(() => window.__pinball.board.phase !== 'title');
  // Settle, launch, then measure.
  await sleep(1500);
  await launchIfWaiting();
  await page.evaluate(() => window.__pinball.perf.reset());
  let taps = 0;
  let holds = 0;
  let launches = 0;
  const end = Date.now() + seconds * 1000;
  let cycle = 0;
  while (Date.now() < end) {
    // A held flipper on the right, then a short tap on the left. Taps are counted by the left
    // flipper's raises, so the two never mix.
    await touch(RIGHT_BUTTON, 350);
    holds++;
    await sleep(250);
    await touch(LEFT_BUTTON, TAP_MS);
    taps++;
    await sleep(300);
    if (++cycle % 4 === 0 && (await launchIfWaiting())) launches++;
  }
  // Let the last tap reach the screen.
  await sleep(300);
  const s = await page.evaluate(() => window.__pinball.perf.snapshot());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.close();
  return {
    rate,
    level,
    canvas: info.canvas,
    dpr: info.dpr,
    fps: s.frameMs.avg > 0 ? 1000 / s.frameMs.avg : 0,
    frameP95: s.frameMs.p95,
    updateMs: s.updateMs.avg,
    drawMs: s.drawMs.avg,
    drawP95: s.drawMs.p95,
    stepsMax: s.steps.max,
    delayAvg: s.inputDelayMs.avg,
    delayP95: s.inputDelayMs.p95,
    delayCount: s.inputDelayMs.count,
    tapsMoved: s.flips.left,
    tapsSent: taps,
    holdsMoved: s.flips.right,
    holdsSent: holds,
    /** Touches the page saw (pointerdown), against touches sent: a gap means lost before the game. */
    pressesSeen: s.presses,
    pressesSent: taps + holds + launches,
  };
}

// ---------- report ----------

const f1 = (n) => n.toFixed(1);
function table(results) {
  const lines = [];
  for (const rate of rates) {
    const rows = results.filter((r) => r.rate === rate);
    if (rows.length === 0) continue;
    lines.push('', `CPU throttling ${rate}x   (canvas ${rows[0].canvas}, devicePixelRatio ${rows[0].dpr})`);
    lines.push('| Level | fps | update ms | draw ms (avg / p95) | input delay ms (avg / p95) | taps moved / sent | holds moved / sent |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const r of rows) {
      lines.push(
        `| ${r.level} | ${f1(r.fps)} | ${f1(r.updateMs)} | ${f1(r.drawMs)} / ${f1(r.drawP95)} | ${f1(r.delayAvg)} / ${f1(r.delayP95)} | ${r.tapsMoved} / ${r.tapsSent} | ${r.holdsMoved} / ${r.holdsSent} |`,
      );
    }
    const mean = (key) => rows.reduce((sum, r) => sum + r[key], 0) / rows.length;
    const sum = (key) => rows.reduce((total, r) => total + r[key], 0);
    lines.push(
      `| all | ${f1(mean('fps'))} | ${f1(mean('updateMs'))} | ${f1(mean('drawMs'))} / ${f1(mean('drawP95'))} | ${f1(mean('delayAvg'))} / ${f1(mean('delayP95'))} | ${sum('tapsMoved')} / ${sum('tapsSent')} | ${sum('holdsMoved')} / ${sum('holdsSent')} |`,
    );
    const seen = sum('pressesSeen');
    const sent = sum('pressesSent');
    if (seen !== sent) lines.push(`(the page saw ${seen} of ${sent} touches sent: the others never reached the game)`);
  }
  return lines.join('\n');
}

// ---------- main ----------

async function main() {
  if (!flag('no-build')) {
    const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit' });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }
  const port = await freePort();
  const preview = spawn(join('node_modules', '.bin', 'vite'), ['preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    stdio: 'ignore',
  });
  const stop = () => preview.kill();
  process.on('exit', stop);
  const base = `http://127.0.0.1:${port}/pin-ball/`;
  let browser;
  try {
    await waitForServer(base);
    browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'], headless: true });
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    // The colour mode (issue 4a): saved as the player's choice before any page loads, so the
    // device setting of the headless browser does not matter.
    const mode = flag('dark') ? 'dark' : 'light';
    await context.addInitScript((m) => localStorage.setItem('pinball.colorMode', m), mode);
    process.stderr.write(`colour mode: ${mode}\n`);
    const results = [];
    for (const rate of rates) {
      for (const level of levels) {
        process.stderr.write(`rate ${rate}x level ${level}...\n`);
        results.push(await runLevel(context, `${base}?perf=1`, rate, level));
      }
    }
    console.log(table(results));
    if (jsonPath) {
      writeFileSync(jsonPath, JSON.stringify({ date: new Date().toISOString(), seconds, results }, null, 2));
      console.log(`\nWrote ${jsonPath}`);
    }
  } finally {
    await browser?.close();
    stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
