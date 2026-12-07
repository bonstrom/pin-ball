import { describe, expect, it } from 'vitest';
import { addScore, createGameState, drain, launch, restart, togglePause } from './game-state';

const playOneBall = (s: ReturnType<typeof createGameState>) => {
  launch(s);
  drain(s);
};

describe('game state', () => {
  it('starts ready with 3 balls', () => {
    expect(createGameState()).toMatchObject({ status: 'ready', ballsLeft: 3, score: 0 });
  });

  it('drain decrements balls and readies the next one', () => {
    const s = createGameState();
    playOneBall(s);
    expect(s).toMatchObject({ status: 'ready', ballsLeft: 2 });
  });

  it('is game over after the 3rd drain', () => {
    const s = createGameState();
    playOneBall(s);
    playOneBall(s);
    playOneBall(s);
    expect(s).toMatchObject({ status: 'gameOver', ballsLeft: 0 });
    drain(s);
    expect(s.ballsLeft).toBe(0);
  });

  it('restart resets score and balls, keeps high score', () => {
    const s = createGameState();
    addScore(s, 500);
    playOneBall(s);
    playOneBall(s);
    playOneBall(s);
    expect(restart(s)).toBe(true);
    expect(s).toMatchObject({ status: 'ready', ballsLeft: 3, score: 0, highScore: 500 });
  });

  it('restart does nothing mid-game', () => {
    const s = createGameState();
    addScore(s, 10);
    expect(restart(s)).toBe(false);
    expect(s.score).toBe(10);
  });

  it('updates the high score only when beaten', () => {
    const s = createGameState(300);
    addScore(s, 200);
    expect(s.highScore).toBe(300);
    addScore(s, 100);
    expect(s.highScore).toBe(300);
    addScore(s, 1);
    expect(s.highScore).toBe(301);
  });

  it('pause returns to the previous status', () => {
    const s = createGameState();
    launch(s);
    togglePause(s);
    expect(s.status).toBe('paused');
    drain(s);
    expect(s.ballsLeft).toBe(3);
    togglePause(s);
    expect(s.status).toBe('playing');
  });
});
