import { describe, expect, it } from 'vitest';
import { addScore, createGameState, currentTarget, drain, launch, restart, setDifficulty, togglePause } from './game-state';
import { FINAL_LEVEL, LEVELS, targetFor } from './levels';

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

describe('difficulty (issue 2b)', () => {
  it('a new game is on Normal unless another difficulty is passed', () => {
    expect(createGameState().difficulty).toBe('normal');
    expect(createGameState(700, 'hard')).toMatchObject({ difficulty: 'hard', highScore: 700, bestBefore: 700 });
  });

  it.each([
    ['easy', 5000],
    ['normal', 12000],
    ['hard', 18000],
  ] as const)('on %s the level 1 door opens at exactly %i level points', (difficulty, target) => {
    const s = createGameState(0, difficulty);
    expect(currentTarget(s)).toBe(target);
    expect(addScore(s, target - 1).doorOpened).toBe(false);
    expect(addScore(s, 1).doorOpened).toBe(true);
    expect(s.doorOpen).toBe(true);
  });

  it('the final star needs the difficulty target of the last level', () => {
    const s = createGameState(0, 'hard');
    s.level = FINAL_LEVEL;
    s.levelScore = targetFor(LEVELS[FINAL_LEVEL]!, 'hard') - 6;
    expect(addScore(s, 0.5).doorOpened).toBe(false);
    expect(addScore(s, 1).doorOpened).toBe(true);
  });

  it('restart keeps the difficulty and high score unless new ones are passed', () => {
    const s = createGameState(100, 'hard');
    addScore(s, 500);
    s.status = 'gameOver';
    expect(restart(s)).toBe(true);
    expect(s).toMatchObject({ difficulty: 'hard', highScore: 500, score: 0 });
    s.status = 'won';
    expect(restart(s, 'easy', 42)).toBe(true);
    expect(s).toMatchObject({ difficulty: 'easy', highScore: 42, bestBefore: 42, status: 'ready' });
  });

  it('setDifficulty works only before the game has started', () => {
    const s = createGameState(10);
    expect(setDifficulty(s, 'hard', 900)).toBe(true);
    expect(s).toMatchObject({ difficulty: 'hard', highScore: 900, bestBefore: 900 });
    launch(s);
    expect(setDifficulty(s, 'easy', 1)).toBe(false);
    expect(s.difficulty).toBe('hard');
    const scored = createGameState();
    addScore(scored, 10);
    expect(setDifficulty(scored, 'easy', 1)).toBe(false);
  });
});
