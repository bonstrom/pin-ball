/**
 * Dev-only URL settings, for testing and screenshots. `src/main.ts` applies them only under
 * `import.meta.env.DEV`. Each entry is `param -> (world, value)`; they run in table order, so an
 * issue adds a setting as one entry at the end. (`?perf=1` is not a dev setting: it lives outside.)
 *
 *   ?level=N (1-6) starts on that level;  &score=N sets the score;  &door=open opens the door;
 *   &magic=full fills the magic meter;  &demo=won|win|over|transition|paused|initials|scores shows that screen;
 *   &ramp=1 serves the ball at the first ramp's mouth, fast enough to go up (issue 1a);
 *   &multiball=1 starts a multiball right after the first launch;
 *   &bonus=N shows the ball bonus count-up for N points;
 *   &difficulty=easy|normal|hard plays on that difficulty (issue 2b);
 *   &special=now sets the table's pony special off at once (issue 3b);
 *   &mode=light|dark shows that colour mode without saving it (issue 4a).
 * Any setting in the URL skips the start card (src/main.ts).
 */
import { parseColorMode, type ColorMode } from './color-mode';
import { parseDifficulty } from './difficulty';
import type { Entry } from './high-scores';
import { togglePause, win } from './game-state';
import { FINAL_LEVEL } from './levels';
import { serveAtRamp } from './ramps';
import { startMultiballAfterLaunch } from './multiball';
import { showBonusDemo } from './scoring-extras';
import { finishNextMission, startOnMission } from './missions-feature';
import { board } from './score-board';
import { triggerSpecial } from './specials/index';
import type { World } from './world';

export type DevSetting = (world: World, value: string) => void;

/** `?mode=`: the colour mode to show without saving it; read by `src/main.ts` (issue 4a). */
export const devColorMode: { forced: ColorMode | null } = { forced: null };

/** `?demo=initials` / `?demo=scores`: the game-over card with the initials entry, or with a full sample table. */
function showScoreCard(world: World, score: number, sample: boolean): void {
  world.game.status = 'gameOver';
  if (world.game.score === 0) world.game.score = score;
  if (sample) board.table = sampleTable();
}

function sampleTable(): Entry[] {
  const initials = ['MIA', 'LEO', 'ZOE', 'AVA', 'MAX', 'ROX', 'JAY', 'KIT', 'BEA', ''];
  return initials.map((name, i) => ({ initials: name, score: 2_400_000 - i * 210_000 - (i === 9 ? 5 : 0), level: Math.max(0, 5 - Math.floor(i / 2)), won: i === 0 || i === 3, date: '2026-12-08' }));
}

/** `?demo=win`: the win card counting up a sample bonus (a 2,700 ball bonus and 2 spare balls). */
function showWinDemo(world: World): void {
  world.game.level = FINAL_LEVEL;
  world.game.ballsLeft = 3;
  win(world.game, 2700);
}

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
    else if (value === 'win') showWinDemo(world);
    else if (value === 'over') world.game.status = 'gameOver';
    else if (value === 'paused') togglePause(world.game);
    else if (value === 'initials') showScoreCard(world, 12345, false);
    else if (value === 'scores') showScoreCard(world, 0, true);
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
  difficulty: (world, value) => {
    const difficulty = parseDifficulty(value);
    board.choice = board.difficulty = board.tab = difficulty;
    world.game.difficulty = difficulty;
    world.game.highScore = world.game.bestBefore = Math.max(world.game.score, board.bestFor(difficulty));
  },
  // Issue 3a: &mission=1|2|3 starts on that mission of the table; &missiondone=1 finishes the
  // current mission on the next shot of its kind.
  mission: (world, value) => {
    const n = Number(value);
    if (n >= 1 && n <= 3) startOnMission(world, n);
  },
  missiondone: (world, value) => {
    if (value === '1') finishNextMission(world);
  },
  special: (world, value) => {
    if (value === 'now') triggerSpecial(world);
  },
  mode: (_world, value) => {
    devColorMode.forced = parseColorMode(value);
  },
};

/** Applies every setting present in the query string `search` (e.g. `location.search`), in table order. Returns whether any was. */
export function applyDevSettings(world: World, search: string, settings: Record<string, DevSetting> = DEV_SETTINGS): boolean {
  const params = new URLSearchParams(search);
  let any = false;
  for (const [param, apply] of Object.entries(settings)) {
    const value = params.get(param);
    if (value !== null) {
      apply(world, value);
      any = true;
    }
  }
  return any;
}
