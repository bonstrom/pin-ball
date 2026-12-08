import { BALLS_PER_GAME } from './config';
import { FINAL_LEVEL, LEVELS } from './levels';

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
}

export function createGameState(highScore = 0): GameState {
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
  };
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
  const level = LEVELS[state.level]!;
  state.score += points;
  state.levelScore += points;
  if (state.score > state.highScore) state.highScore = state.score;
  const doorOpened = !state.doorOpen && state.levelScore >= level.target;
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

/** The final target was hit: the game ends as a win. */
export function win(state: GameState): void {
  if (isOver(state)) return;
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

/** Starts a new game at level 1 after game over or a win, keeping the high score. */
export function restart(state: GameState): boolean {
  if (!isOver(state)) return false;
  Object.assign(state, createGameState(state.highScore));
  return true;
}
