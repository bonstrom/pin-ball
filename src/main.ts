import { ColorModeSetting, type ColorMode } from './color-mode';
import { TABLE } from './config';
import { readControls } from './controls';
import { applyDevSettings, devColorMode } from './dev';
import { setDifficulty, togglePause } from './game-state';
import { Input } from './input';
import { isMuted, setAway, setMuted, setPaused, setTempoScale, setTrack } from './music';
import { PerfRecorder, perfRequested } from './perf';
import { startPerfOverlay } from './perf-overlay';
import { createRenderer, startLoop } from './render';
import { audioLatencyMs, play, unlockAudio } from './sound';
import { board } from './score-board';
import { KEYS, load, loadColorMode, save, saveColorMode } from './storage';
import { TouchInput } from './touch';
import { winCount } from './win-count';
import { World } from './world';

const world = new World(board.best);
// The game waits behind the start card on the difficulty last picked (issue 2b).
setDifficulty(world.game, board.choice, board.bestFor(board.choice));
board.showTitle();

// Dev only, for testing and screenshots: the URL settings in src/dev.ts. Any of them skips the start card.
if (import.meta.env.DEV && applyDevSettings(world, location.search) && board.phase === 'title') board.phase = 'idle';
setMuted(load(KEYS.muted) === '1');

// Light or dark (issue 4a): the device setting until the player picks one with L or the sun / moon icon.
const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
const colorMode = new ColorModeSetting({ load: loadColorMode, save: saveColorMode }, darkQuery?.matches ?? false, devColorMode.forced);
/** The browser's bar colour on phones, per mode (the middle of the page gradient in index.html). */
const PAGE_BAR: Record<ColorMode, string> = { light: '#e9ddff', dark: '#1a1230' }; // one per mode, as in index.html
/** The page around the canvas follows the mode (the CSS in index.html), and so do the phone's bars. */
const showMode = () => {
  const mode = colorMode.mode;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_BAR[mode]);
};
darkQuery?.addEventListener?.('change', (e) => {
  colorMode.deviceChanged(e.matches);
  showMode();
});
showMode();

// The music plays only while the tab is visible and the window has focus.
const updateAway = () => setAway(document.hidden || !document.hasFocus());
document.addEventListener('visibilitychange', updateAway);
window.addEventListener('blur', updateAway);
window.addEventListener('focus', updateAway);
updateAway();

/** Aiming was started by tapping the sparkle spawn; it stays on until the next tap fires. */
let touchAiming = false;

const input = new Input(window, unlockAudio, () => {
  // Losing focus must not fire a bullet.
  world.aim.active = false;
  touchAiming = false;
});
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
/** The canvas on screen, read once after each resize rather than on every touch (it forces a layout). */
let canvasRect: DOMRect | null = null;
const forgetRect = () => (canvasRect = null);
window.addEventListener('resize', forgetRect);
window.addEventListener('orientationchange', forgetRect);
const touch = new TouchInput(
  window,
  (clientX, clientY) => {
    const rect = (canvasRect ??= canvas.getBoundingClientRect());
    return {
      x: ((clientX - rect.left) / rect.width) * TABLE.width,
      y: ((clientY - rect.top) / rect.height) * (TABLE.height + TABLE.hudHeight) - TABLE.hudHeight,
    };
  },
  unlockAudio,
);
const draw = createRenderer(canvas);

// `?perf=1` (also on the live site): timing overlay, and hooks for the `npm run perf` bench.
const perf = new PerfRecorder(perfRequested(location.search));
if (perf.enabled) {
  window.addEventListener('pointerdown', (e) => perf.press(e.timeStamp));
  window.addEventListener('keydown', (e) => {
    if (!e.repeat) perf.press(e.timeStamp);
  });
  startPerfOverlay(perf, canvas, audioLatencyMs);
  (window as unknown as { __pinball: unknown }).__pinball = { world, perf, board };
}
/** Flipper controls of the previous step, to tell which flipper a `paddle` event was for. */
let flippersBefore = { left: false, right: false };
/** A short tap counts for exactly one step: forget latched presses after each one (and while paused). */
const clearLatches = () => {
  input.clearLatch();
  touch.clearLatch();
};

startLoop(
  () => {
    const taps = touch.takeTaps();
    // On touch: the HUD pauses and any tap resumes. A new game takes a tap on the card, not a
    // flipper button, so a last mash of the flippers doesn't skip the game-over screen.
    if (input.takePress('KeyM') || taps.includes('mute')) {
      setMuted(!isMuted());
      save(KEYS.muted, isMuted() ? '1' : '0');
    }
    if (input.takePress('KeyL') || taps.includes('colorMode')) {
      colorMode.toggle();
      showMode();
    }
    // P is taken on the start card too, but does nothing there (the game has not started).
    const onTitle = board.phase === 'title';
    const pausePressed = input.takePress('KeyP');
    if (!onTitle && (pausePressed || taps.includes('pause') || (world.game.status === 'paused' && taps.some((zone) => zone !== 'mute' && zone !== 'colorMode')))) {
      togglePause(world.game);
    }
    // The start card and the high-score tables: initials first when the score makes it; true starts a new game.
    // On a win the bonus counts up first (issue 3c); the board waits and the count-up takes Enter and the taps.
    const counting = winCount.update(world.game, input, taps, performance.now());
    for (const event of winCount.takeEvents()) play(event);
    const enter = !counting && board.update(world.game, input, taps, performance.now());
    touch.entryZones = board.phase === 'entering';
    touch.card = board.phase === 'title' ? 'title' : board.phase === 'entering' ? 'entering' : board.phase === 'idle' ? null : 'shown';
    // Music: the tune of the level; silent on the start card and when the game ends (a win has its jingle); calm when paused.
    const over = world.game.status === 'gameOver' || world.game.status === 'won';
    setTrack(over || onTitle ? -1 : world.game.level);
    setPaused(world.game.status === 'paused');
    setTempoScale(world.multiballActive ? 1.15 : 1);
    const spacePressed = input.takePress('Space');
    // While paused everything but P is ignored.
    if (world.game.status === 'paused') return clearLatches();
    if (onTitle) {
      // The start card: the game behind it does not step, so the plunger, flippers and magic shot
      // do nothing; it follows the choice, so the HUD shows its tag and best score.
      setDifficulty(world.game, board.choice, board.bestFor(board.choice));
      return clearLatches();
    }
    if (enter) world.restart(board.choice, board.bestFor(board.choice));
    let shotPressed = false;
    if (taps.includes('shot')) {
      if (world.aim.active) touchAiming = false;
      else if (world.canFire) touchAiming = shotPressed = true;
    }
    const controls = readControls(input, touch, touchAiming, spacePressed || shotPressed);
    world.step(controls);
    clearLatches();
    // A flipper press skips the ball bonus count-up (issue 1d); read after the step, off the flipper path.
    if (world.serveHeld && ((controls.left && !flippersBefore.left) || (controls.right && !flippersBefore.right))) world.skipHold();
    // Fired, or aiming was cancelled (level change, blur).
    if (!world.aim.active) touchAiming = false;
    for (const event of world.takeEvents()) {
      play(event);
      if (event === 'paddle') {
        if (controls.left && !flippersBefore.left) perf.flip('left');
        if (controls.right && !flippersBefore.right) perf.flip('right');
      }
    }
    flippersBefore = { left: controls.left, right: controls.right };
  },
  () => draw(world, touch, colorMode.mode),
  perf,
);

// Installable on a phone (PWA): the service worker in public/sw.js caches the game for offline play.
// Production only, so the dev server never serves stale cached code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
