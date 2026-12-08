import { BALLS_PER_GAME, WIN_BONUS } from './config';
import { DEFAULT_DIFFICULTY, type Difficulty } from './difficulty';
import { FINAL_LEVEL, LEVELS, targetFor } from './levels';

export type Status = 'ready' | 'playing' | 'paused' | 'gameOver' | 'won';

export interface GameState {
  status: Status;
  /** Status to return to when unpausing. */
  resumeStatus: 'ready' | 'playing';
  /** Total score over all levels. */
  score: number;
  highScore: number;
  /** The high score when this game started, to tell whether it was beaten. */
  bestBefore: number;
  /** Balls left, including the one in play. */
  ballsLeft: number;
  /** Index into LEVELS. */
  level: number;
  /** Points scored on the current level; they open the door. */
  levelScore: number;
  /** The level target is reached: the door is open (or, on the final level, the final target is up). */
  doorOpen: boolean;
  /** Picked before the game (issue 2b); it sets the level targets and which high-score table counts. */
  difficulty: Difficulty;
  /** What the final star paid (issue 3c); null until a win. Already in `score`. */
  winBonus: WinBonus | null;
}

/** The three parts of a win payout. `total` = `ball` + `base` + `spares`, and is in `GameState.score`. */
export interface WinBonus {
  /** The winning ball's end-of-ball bonus (already multiplied like any award). */
  ball: number;
  /** The flat win bonus. */
  base: number;
  /** Balls left besides the winning one. */
  spareBalls: number;
  /** Points for the spare balls. */
  spares: number;
  total: number;
}

/** `highScore` is the best score of `difficulty`'s table (the HUD's BEST). */
export function createGameState(highScore = 0, difficulty: Difficulty = DEFAULT_DIFFICULTY): GameState {
  return {
    status: 'ready',
    resumeStatus: 'ready',
    score: 0,
    highScore,
    bestBefore: highScore,
    ballsLeft: BALLS_PER_GAME,
    level: 0,
    levelScore: 0,
    doorOpen: false,
    difficulty,
    winBonus: null,
  };
}

/** The level points that open the current level's door (or summon the final star). */
export function currentTarget(state: Pick<GameState, 'level' | 'difficulty'>): number {
  return targetFor(LEVELS[state.level]!, state.difficulty);
}

/**
 * Changes the difficulty of a game that has not started yet (the start card): status `ready` on
 * level 1 with no score and every ball. Takes the new table's best score as the high score.
 * Returns false and changes nothing once the game is under way.
 */
export function setDifficulty(state: GameState, difficulty: Difficulty, highScore: number): boolean {
  const fresh = state.status === 'ready' && state.level === 0 && state.score === 0 && state.ballsLeft === BALLS_PER_GAME;
  if (!fresh) return false;
  state.difficulty = difficulty;
  state.highScore = state.bestBefore = highScore;
  return true;
}

const isOver = (state: GameState) => state.status === 'gameOver' || state.status === 'won';

export interface ScoreResult {
  /** Points actually added, after the level multiplier. */
  points: number;
  /** This hit reached the level target. */
  doorOpened: boolean;
}

/** Adds `basePoints` times the level multiplier to the total and the level score. */
export function addScore(state: GameState, basePoints: number): ScoreResult {
  return addPoints(state, basePoints * LEVELS[state.level]!.multiplier);
}

/**
 * Adds `points` exactly as given (already multiplied; see `scoreMultiplier` in `src/scoring.ts`)
 * to the total and the level score, and opens the door when the level target is reached.
 */
export function addPoints(state: GameState, points: number): ScoreResult {
  if (isOver(state)) return { points: 0, doorOpened: false };
  state.score += points;
  state.levelScore += points;
  if (state.score > state.highScore) state.highScore = state.score;
  const doorOpened = !state.doorOpen && state.levelScore >= currentTarget(state);
  if (doorOpened) state.doorOpen = true;
  return { points, doorOpened };
}

/**
 * Moves on to the next level with the ball back on the plunger, and awards an extra ball.
 * Does nothing on the final level.
 */
export function advanceLevel(state: GameState): boolean {
  if (isOver(state) || state.level >= FINAL_LEVEL) return false;
  state.level += 1;
  state.ballsLeft += 1;
  state.levelScore = 0;
  state.doorOpen = false;
  state.status = 'ready';
  return true;
}

/**
 * The final target was hit: the game ends as a win and pays the win bonus, all at once, so the
 * score is final the moment the star is hit (the card's count-up is display only).
 * `ballBonus` is the winning ball's end-of-ball bonus, already multiplied. Spare balls are
 * `ballsLeft - 1`: the ball that hit the star does not count. The win bonus and the spares are
 * flat (no multiplier) and added directly, not through `addScore`, which would multiply them.
 * A second call adds nothing.
 */
export function win(state: GameState, ballBonus = 0): void {
  if (isOver(state)) return;
  const spareBalls = Math.max(0, state.ballsLeft - 1);
  const spares = spareBalls * WIN_BONUS.perSpareBall;
  const total = ballBonus + WIN_BONUS.base + spares;
  state.winBonus = { ball: ballBonus, base: WIN_BONUS.base, spareBalls, spares, total };
  state.score += total;
  state.status = 'won';
  if (state.score > state.highScore) state.highScore = state.score;
}

export function launch(state: GameState): void {
  if (state.status === 'ready') state.status = 'playing';
}

export function drain(state: GameState): void {
  if (state.status !== 'playing' && state.status !== 'ready') return;
  state.ballsLeft -= 1;
  state.status = state.ballsLeft > 0 ? 'ready' : 'gameOver';
}

/** The ball saver caught a drain: the same ball goes back on the plunger and no ball is lost. */
export function saveBall(state: GameState): void {
  if (state.status === 'playing') state.status = 'ready';
}

export function togglePause(state: GameState): void {
  if (state.status === 'paused') {
    state.status = state.resumeStatus;
  } else if (state.status !== 'gameOver' && state.status !== 'won') {
    state.resumeStatus = state.status;
    state.status = 'paused';
  }
}

/**
 * Starts a new game at level 1 after game over or a win. Keeps the difficulty and the high score
 * unless new ones are passed (a new difficulty comes with its own table's best score).
 */
export function restart(state: GameState, difficulty: Difficulty = state.difficulty, highScore = state.highScore): boolean {
  if (!isOver(state)) return false;
  Object.assign(state, createGameState(highScore, difficulty));
  return true;
}
