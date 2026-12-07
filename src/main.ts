import { HIGH_SCORE_KEY } from './config';
import { togglePause } from './game-state';
import { Input } from './input';
import { createRenderer, startLoop } from './render';
import { play, unlockAudio } from './sound';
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

// Dev only: `?level=N` (1-6) starts on that level.
if (import.meta.env.DEV) {
  const level = Number(new URLSearchParams(location.search).get('level'));
  if (level >= 1) world.jumpToLevel(level - 1);
}
let savedHighScore = world.game.highScore;

const input = new Input(window, unlockAudio, () => {
  // Losing focus must not fire a bullet.
  world.aim.active = false;
});
const draw = createRenderer(document.querySelector<HTMLCanvasElement>('#game')!);

startLoop(
  () => {
    if (input.takePress('KeyP')) togglePause(world.game);
    const enter = input.takePress('Enter');
    const spacePressed = input.takePress('Space');
    // While paused everything but P is ignored.
    if (world.game.status === 'paused') return;
    if (enter) world.restart();
    world.step({
      left: input.isDown('ArrowLeft'),
      right: input.isDown('ArrowRight'),
      down: input.isDown('ArrowDown'),
      space: input.isDown('Space'),
      spacePressed,
    });
    for (const event of world.takeEvents()) play(event);
    if (world.game.highScore > savedHighScore) {
      savedHighScore = world.game.highScore;
      saveHighScore(savedHighScore);
    }
  },
  () => draw(world),
);
