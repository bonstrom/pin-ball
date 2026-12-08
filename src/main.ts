import { TABLE } from './config';
import { readControls } from './controls';
import { applyDevSettings } from './dev';
import { togglePause } from './game-state';
import { Input } from './input';
import { isMuted, setAway, setMuted, setPaused, setTempoScale, setTrack } from './music';
import { PerfRecorder, perfRequested } from './perf';
import { startPerfOverlay } from './perf-overlay';
import { createRenderer, startLoop } from './render';
import { audioLatencyMs, play, unlockAudio } from './sound';
import { board } from './score-board';
import { KEYS, load, save, saveHighScore } from './storage';
import { TouchInput } from './touch';
import { World } from './world';

const world = new World(board.best);

// Dev only, for testing and screenshots: the URL settings in src/dev.ts.
if (import.meta.env.DEV) applyDevSettings(world, location.search);
let savedHighScore = world.game.highScore;
setMuted(load(KEYS.muted) === '1');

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
  (window as unknown as { __pinball: unknown }).__pinball = { world, perf };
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
    if (input.takePress('KeyP') || taps.includes('pause') || (world.game.status === 'paused' && taps.some((zone) => zone !== 'mute'))) {
      togglePause(world.game);
    }
    // The high-score table: asks for initials first when the score makes it; true starts a new game.
    const enter = board.update(world.game, input, taps, performance.now());
    touch.entryZones = board.phase === 'entering';
    // Music: the tune of the level; silent when the game ends (a win has its jingle); calm when paused.
    const over = world.game.status === 'gameOver' || world.game.status === 'won';
    setTrack(over ? -1 : world.game.level);
    setPaused(world.game.status === 'paused');
    setTempoScale(world.multiballActive ? 1.15 : 1);
    const spacePressed = input.takePress('Space');
    // While paused everything but P is ignored.
    if (world.game.status === 'paused') return clearLatches();
    if (enter) world.restart();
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
    if (world.game.highScore > savedHighScore) {
      savedHighScore = world.game.highScore;
      saveHighScore(savedHighScore);
    }
  },
  () => draw(world, touch),
  perf,
);
