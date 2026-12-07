import { BALLS_PER_GAME } from './config';

export type Status = 'ready' | 'playing' | 'paused' | 'gameOver';

export interface GameState {
  status: Status;
  /** Status to return to when unpausing. */
  resumeStatus: 'ready' | 'playing';
  score: number;
  highScore: number;
  /** Balls left, including the one in play. */
  ballsLeft: number;
}

export function createGameState(highScore = 0): GameState {
  return { status: 'ready', resumeStatus: 'ready', score: 0, highScore, ballsLeft: BALLS_PER_GAME };
}

export function addScore(state: GameState, points: number): void {
  if (state.status === 'gameOver') return;
  state.score += points;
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

export function togglePause(state: GameState): void {
  if (state.status === 'paused') {
    state.status = state.resumeStatus;
  } else if (state.status !== 'gameOver') {
    state.resumeStatus = state.status;
    state.status = 'paused';
  }
}

/** Starts a new game after game over, keeping the high score. */
export function restart(state: GameState): boolean {
  if (state.status !== 'gameOver') return false;
  Object.assign(state, createGameState(state.highScore));
  return true;
}
