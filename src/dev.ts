/**
 * Dev-only URL settings, for testing and screenshots. `src/main.ts` applies them only under
 * `import.meta.env.DEV`. Each entry is `param -> (world, value)`; they run in table order, so an
 * issue adds a setting as one entry at the end. (`?perf=1` is not a dev setting: it lives outside.)
 *
 *   ?level=N (1-6) starts on that level;  &score=N sets the score;  &door=open opens the door;
 *   &magic=full fills the magic meter;  &demo=won|over|transition|paused shows that screen;
 *   &ramp=1 serves the ball at the first ramp's mouth, fast enough to go up (issue 1a);
 *   &multiball=1 starts a multiball right after the first launch;
 *   &bonus=N shows the ball bonus count-up for N points.
 */
import { togglePause, win } from './game-state';
import { serveAtRamp } from './ramps';
import { startMultiballAfterLaunch } from './multiball';
import { showBonusDemo } from './scoring-extras';
import type { World } from './world';

export type DevSetting = (world: World, value: string) => void;

export const DEV_SETTINGS: Record<string, DevSetting> = {
  level: (world, value) => {
    const level = Number(value);
    if (level >= 1) world.jumpToLevel(level - 1);
  },
  score: (world, value) => {
    const score = Number(value);
    if (score > 0) world.game.score = world.game.levelScore = score;
  },
  door: (world, value) => {
    if (value === 'open') world.forceDoorOpen();
  },
  magic: (world, value) => {
    if (value === 'full') world.charge.value = world.charge.threshold;
  },
  demo: (world, value) => {
    if (value === 'won') win(world.game);
    else if (value === 'over') world.game.status = 'gameOver';
    else if (value === 'paused') togglePause(world.game);
    else if (value === 'transition') world.transition = { toLevel: Math.min(5, world.game.level + 1), untilMs: Infinity };
  },
  ramp: (world, value) => {
    if (value === '1') serveAtRamp(world);
  },
  multiball: (world, value) => {
    if (value === '1') startMultiballAfterLaunch(world);
  },
  bonus: (world, value) => {
    const points = Number(value);
    if (points > 0) showBonusDemo(world, points);
  },
};

/** Applies every setting present in the query string `search` (e.g. `location.search`), in table order. */
export function applyDevSettings(world: World, search: string, settings: Record<string, DevSetting> = DEV_SETTINGS): void {
  const params = new URLSearchParams(search);
  for (const [param, apply] of Object.entries(settings)) {
    const value = params.get(param);
    if (value !== null) apply(world, value);
  }
}
