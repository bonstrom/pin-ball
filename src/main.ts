import { HIGH_SCORE_KEY, TABLE } from './config';
import { readControls } from './controls';
import { togglePause, win } from './game-state';
import { Input } from './input';
import { PerfRecorder, perfRequested } from './perf';
import { startPerfOverlay } from './perf-overlay';
import { createRenderer, startLoop } from './render';
import { audioLatencyMs, play, unlockAudio } from './sound';
import { TouchInput } from './touch';
import { World } from './world';

// Storage can be unavailable (privacy modes); the game still works without it.
function loadHighScore(): number {
  try {
    return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore: the score just won't persist.
  }
}

const world = new World(loadHighScore());

// Dev only, for testing and screenshots:
//   ?level=N (1-6) starts on that level;  &score=N sets the score;  &door=open opens the door;
//   &magic=full fills the magic meter;  &demo=won|over|transition|paused shows that screen.
if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  const level = Number(params.get('level'));
  if (level >= 1) world.jumpToLevel(level - 1);
  const score = Number(params.get('score'));
  if (score > 0) world.game.score = world.game.levelScore = score;
  if (params.get('door') === 'open') world.forceDoorOpen();
  if (params.get('magic') === 'full') world.charge.value = world.charge.threshold;
  const demo = params.get('demo');
  if (demo === 'won') win(world.game);
  else if (demo === 'over') world.game.status = 'gameOver';
  else if (demo === 'paused') togglePause(world.game);
  else if (demo === 'transition') world.transition = { toLevel: Math.min(5, world.game.level + 1), untilMs: Infinity };
}
let savedHighScore = world.game.highScore;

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
    const over = world.game.status === 'gameOver' || world.game.status === 'won';
    // On touch: the HUD pauses and any tap resumes. A new game takes a tap on the card, not a
    // flipper button, so a last mash of the flippers doesn't skip the game-over screen.
    if (input.takePress('KeyP') || taps.includes('pause') || (world.game.status === 'paused' && taps.length > 0)) {
      togglePause(world.game);
    }
    const enter = input.takePress('Enter') || (over && taps.includes('none'));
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
