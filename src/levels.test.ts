import { describe, expect, it } from 'vitest';
import { createCharge } from './charge';
import { BALLS_PER_GAME, WIN_BONUS } from './config';
import { addScore, advanceLevel, createGameState, drain, launch, restart, togglePause, win } from './game-state';
import { FINAL_LEVEL, LEVELS, targetFor } from './levels';
import { award, createTargetBank, hitTarget } from './scoring';

describe('levels', () => {
  it('has the six ponies in order with rising multipliers and targets', () => {
    expect(LEVELS.map((l) => l.pony)).toEqual([
      'Buttercup',
      'Cider',
      'Confetti',
      'Crystal',
      'Gale',
      'Nova',
    ]);
    LEVELS.forEach((l, i) => {
      expect(l.multiplier).toBe(i + 1);
      if (i > 0) expect(targetFor(l, 'normal')).toBeGreaterThan(targetFor(LEVELS[i - 1]!, 'normal'));
      expect(l.final).toBe(i === FINAL_LEVEL);
    });
  });

  it.each(LEVELS.map((l, i) => [i, l.multiplier]))('level %i multiplies points by %i', (level, multiplier) => {
    const s = createGameState();
    s.level = level;
    expect(addScore(s, 100).points).toBe(100 * multiplier);
    expect(s.score).toBe(100 * multiplier);
    expect(s.levelScore).toBe(100 * multiplier);
  });

  it('opens the door exactly when the level target is reached, once', () => {
    const s = createGameState();
    const target = targetFor(LEVELS[0]!, 'normal');
    expect(addScore(s, target - 1).doorOpened).toBe(false);
    expect(s.doorOpen).toBe(false);
    expect(addScore(s, 1).doorOpened).toBe(true);
    expect(s.doorOpen).toBe(true);
    expect(addScore(s, 100).doorOpened).toBe(false);
    expect(s.doorOpen).toBe(true);
  });

  it('advanceLevel resets level points and the door, keeps total and high score, and adds a ball', () => {
    const s = createGameState();
    launch(s);
    drain(s);
    launch(s);
    addScore(s, targetFor(LEVELS[0]!, 'normal'));
    expect(advanceLevel(s)).toBe(true);
    expect(s).toMatchObject({
      level: 1,
      levelScore: 0,
      doorOpen: false,
      status: 'ready',
      score: targetFor(LEVELS[0]!, 'normal'),
      highScore: targetFor(LEVELS[0]!, 'normal'),
      ballsLeft: BALLS_PER_GAME,
    });
    // Level 2 doubles, so the same base points count twice towards the new target.
    addScore(s, 10);
    expect(s.levelScore).toBe(20);
    expect(s.score).toBe(targetFor(LEVELS[0]!, 'normal') + 20);
  });

  it('advanceLevel does nothing on the final level', () => {
    const s = createGameState();
    s.level = FINAL_LEVEL;
    s.levelScore = 123;
    expect(advanceLevel(s)).toBe(false);
    expect(s).toMatchObject({ level: FINAL_LEVEL, levelScore: 123 });
  });

  it('win ends the game, records the high score and stops scoring and pausing', () => {
    const s = createGameState(10);
    s.level = FINAL_LEVEL;
    launch(s);
    addScore(s, 50);
    win(s);
    expect(s.status).toBe('won');
    // 300 played, plus the win bonus (issue 3c) with 2 spare balls.
    const total = 300 + WIN_BONUS.base + 2 * WIN_BONUS.perSpareBall;
    expect(s.highScore).toBe(total);
    expect(addScore(s, 100)).toEqual({ points: 0, doorOpened: false });
    expect(s.score).toBe(total);
    togglePause(s);
    expect(s.status).toBe('won');
    drain(s);
    expect(s.ballsLeft).toBe(BALLS_PER_GAME);
    expect(advanceLevel(s)).toBe(false);
  });

  it('restart after a win goes back to level 1 with fresh balls', () => {
    const s = createGameState();
    s.level = FINAL_LEVEL;
    launch(s);
    addScore(s, 1000);
    win(s);
    expect(restart(s)).toBe(true);
    expect(s).toMatchObject({
      status: 'ready',
      level: 0,
      levelScore: 0,
      doorOpen: false,
      score: 0,
      ballsLeft: BALLS_PER_GAME,
      highScore: 6000 + WIN_BONUS.base + 2 * WIN_BONUS.perSpareBall,
    });
  });

  it('restart after game over also goes back to level 1', () => {
    const s = createGameState();
    s.level = 3;
    for (let i = 0; i < BALLS_PER_GAME; i++) {
      launch(s);
      drain(s);
    }
    expect(restart(s)).toBe(true);
    expect(s.level).toBe(0);
  });

  it('award fills the charge with multiplied ball points only and reports the door', () => {
    const ctx = { game: createGameState(), charge: createCharge(100000) };
    ctx.game.level = 2;
    award(ctx, 'ball', 'bumper');
    expect(ctx.charge.value).toBe(300);
    award(ctx, 'bullet', 'bumper');
    expect(ctx.charge.value).toBe(300);
    expect(ctx.game.score).toBe(600);
    ctx.game.levelScore = targetFor(LEVELS[2]!, 'normal') - 1;
    expect(award(ctx, 'bullet', 'slingshot').doorOpened).toBe(true);
  });

  it('a target bank reports when its hits open the door', () => {
    const ctx = { game: createGameState(), charge: createCharge(100000) };
    ctx.game.levelScore = targetFor(LEVELS[0]!, 'normal') - 1000;
    const bank = createTargetBank(1);
    // Target 250 alone falls short; the bank bonus that follows opens the door.
    expect(hitTarget(ctx, bank, 'ball', 0)).toEqual({ scored: true, completed: true, doorOpened: true });
  });
});

describe('targets per difficulty (issue 2b)', () => {
  it("Easy is exactly the game's original targets (commit e5d8377)", () => {
    expect(LEVELS.map((l) => targetFor(l, 'easy'))).toEqual([5000, 12000, 21000, 32000, 45000, 60000]);
  });

  it('Normal and Hard are the guessed targets (Hard is 1.5× Normal)', () => {
    expect(LEVELS.map((l) => targetFor(l, 'normal'))).toEqual([12000, 40000, 80000, 125000, 140000, 200000]);
    expect(LEVELS.map((l) => targetFor(l, 'hard'))).toEqual([18000, 60000, 120000, 190000, 210000, 300000]);
  });

  it.each(['easy', 'normal', 'hard'] as const)('rises level by level on %s', (d) => {
    LEVELS.forEach((l, i) => {
      if (i > 0) expect(targetFor(l, d)).toBeGreaterThan(targetFor(LEVELS[i - 1]!, d));
    });
  });

  it('is easy ≤ normal ≤ hard on each level', () => {
    for (const l of LEVELS) {
      expect(targetFor(l, 'easy')).toBeLessThanOrEqual(targetFor(l, 'normal'));
      expect(targetFor(l, 'normal')).toBeLessThanOrEqual(targetFor(l, 'hard'));
    }
  });

  it("targetFor reads the level's target for that difficulty", () => {
    expect(targetFor({ targets: { easy: 1, normal: 2, hard: 3 } }, 'hard')).toBe(3);
  });
});
