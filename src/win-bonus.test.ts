/** Issue 3c: the win bonus (rules, scripted games, the count-up and the board waiting for it). */
import Matter from 'matter-js';
import { describe, expect, it } from 'vitest';
import { BALL_BONUS, WIN_BONUS } from './config';
import { DIFFICULTY_IDS, type Difficulty } from './difficulty';
import { addScore, createGameState, restart, win } from './game-state';
import type { Entry } from './high-scores';
import { FINAL_LEVEL, LEVELS } from './levels';
import { startMultiball } from './multiball';
import { ScoreBoard, ENTRY_LOCK_MS, type EntryInput, type ScoreStore } from './score-board';
import { DOOR } from './table';
import { WIN_COUNT, WinCount, winCountView } from './win-count';
import { NO_CONTROLS, World, type GameEvent } from './world';

const { Body } = Matter;

const finalState = (ballsLeft: number) => {
  const s = createGameState();
  s.level = FINAL_LEVEL;
  s.status = 'playing';
  s.ballsLeft = ballsLeft;
  return s;
};

describe('win(): the bonus in the game state', () => {
  it('pays 50,000 + 25,000 per spare ball (ballsLeft - 1) plus the ball bonus passed in', () => {
    for (const [balls, extra] of [[1, 0], [2, 25000], [3, 50000], [4, 75000]] as const) {
      const s = finalState(balls);
      s.score = 1000;
      win(s, 270);
      expect(s.winBonus).toEqual({ ball: 270, base: 50000, spareBalls: balls - 1, spares: extra, total: 270 + 50000 + extra });
      expect(s.score).toBe(1000 + 270 + 50000 + extra);
      expect(s.status).toBe('won');
    }
  });

  it('the last ball pays the win bonus and no spares', () => {
    const s = finalState(1);
    win(s);
    expect(s.winBonus).toMatchObject({ spareBalls: 0, spares: 0, total: WIN_BONUS.base });
    expect(s.score).toBe(50000);
  });

  it('is flat: no level multiplier, and the same on every difficulty', () => {
    for (const difficulty of DIFFICULTY_IDS) {
      const s = finalState(3);
      s.difficulty = difficulty;
      win(s);
      expect(s.score, difficulty).toBe(100000);
    }
  });

  it('raises the high score, and a second win() adds nothing', () => {
    const s = finalState(2);
    s.highScore = 10;
    win(s, 100);
    expect(s.highScore).toBe(s.score);
    const after = { ...s };
    win(s, 999);
    expect(s).toEqual(after);
    expect(addScore(s, 100).points).toBe(0);
  });

  it('restart clears it', () => {
    const s = finalState(2);
    win(s);
    expect(restart(s)).toBe(true);
    expect(s.winBonus).toBeNull();
  });
});

describe('a scripted win on the final level', () => {
  /** A Nova game with the star up, `spares` balls besides the winning one and a ball bonus tally. */
  function setup(spares: number, difficulty: Difficulty = 'normal') {
    const world = new World();
    world.jumpToLevel(FINAL_LEVEL);
    world.game.difficulty = difficulty;
    world.game.status = 'playing';
    world.game.ballsLeft = 1 + spares;
    world.forceDoorOpen();
    const ball = world.balls[0]!;
    for (let i = 0; i < 3; i++) world.shot('bumper', '0', ball);
    world.shot('target', '0:0', ball);
    world.game.score += 12345;
    return { world, ball, ballBonus: (3 * BALL_BONUS.bumper + BALL_BONUS.target) * LEVELS[FINAL_LEVEL]!.multiplier };
  }
  const hitStar = (world: World) => {
    world.ballFlipped = true;
    const { x, y } = DOOR.finalTarget;
    Body.setPosition(world.ball, { x, y: y + 60 });
    Body.setVelocity(world.ball, { x: 0, y: -12 });
    for (let i = 0; i < 15; i++) world.step(NO_CONTROLS);
  };

  it.each(DIFFICULTY_IDS.flatMap((d) => [0, 1, 2].map((n) => [d, n] as const)))('%s, %i spare balls: score = before + ball bonus + 50,000 + 25,000 per spare', (difficulty, spares) => {
    const { world, ballBonus } = setup(spares, difficulty);
    const before = world.game.score;
    hitStar(world);
    expect(world.game.status).toBe('won');
    expect(world.game.score).toBe(before + ballBonus + 50000 + 25000 * spares);
    expect(world.game.winBonus).toMatchObject({ ball: ballBonus, base: 50000, spareBalls: spares });
  });

  it('the ball bonus is paid once, inside the win: the star event comes with winBonus', () => {
    const { world, ballBonus } = setup(1);
    const before = world.game.score;
    hitStar(world);
    const events = world.takeEvents();
    expect(events.filter((e) => e === 'winBonus')).toHaveLength(1);
    expect(events).toContain('victory');
    expect(world.game.score - before).toBe(ballBonus + 75000);
  });

  it('holding both spare balls back pays 50,000 more than draining them first (the proof)', () => {
    // (a) the star at once with 2 spare balls.
    const a = setup(2);
    hitStar(a.world);
    // (b) the same state, but both spare balls drained without scoring first; the star on the last.
    const b = setup(2);
    b.world.game.status = 'playing';
    for (let i = 0; i < 2; i++) {
      b.world.endBall(b.world.balls[0]!, 'drain');
      expect(b.world.game.status).toBe('ready');
      b.world.game.status = 'playing';
    }
    expect(b.world.game.ballsLeft).toBe(1);
    // The ball bonus of the drained balls was paid on the way (the tally went with them), so compare
    // from the score just before each star, minus what the ball bonus of that ball is.
    const scoreA = a.world.game.score - a.world.game.winBonus!.total;
    const startB = b.world.game.score;
    b.world.forceDoorOpen();
    hitStar(b.world);
    const gotB = b.world.game.score - startB;
    // (a) pays ball bonus + 50,000 + 2 × 25,000; (b) only 50,000 (empty tally, no spares).
    expect(a.world.game.winBonus!.total - a.ballBonus).toBe(100000);
    expect(gotB).toBe(50000);
    expect(a.world.game.winBonus!.total - a.ballBonus - gotB).toBe(50000);
    expect(scoreA).toBeGreaterThan(0);
  });

  it('winning on the last ball pays 50,000 and no spare-ball bonus', () => {
    const { world, ballBonus } = setup(0);
    const before = world.game.score;
    hitStar(world);
    expect(world.game.winBonus).toMatchObject({ spareBalls: 0, spares: 0 });
    expect(world.game.score).toBe(before + ballBonus + 50000);
  });

  it('a multiball: the others are removed, the win bonus is flat and paid once, the ball bonus is level only (no ×2)', () => {
    const { world } = setup(2);
    world.game.status = 'playing';
    expect(startMultiball(world)).toBe(true);
    expect(world.balls.length).toBe(3);
    expect(world.multipliers.get('multiball')).toBe(2);
    // The tally of the whole turn (3 bumpers and a target). The x2 of the multiball is not applied
    // to the win: the ball bonus is the level's multiplier only, the rest is flat.
    const before = world.game.score;
    const level = LEVELS[FINAL_LEVEL]!.multiplier;
    hitStar(world);
    expect(world.game.status).toBe('won');
    expect(world.balls.filter((b) => b.state !== 'parked')).toHaveLength(0);
    const ball = (3 * BALL_BONUS.bumper + BALL_BONUS.target) * level;
    // Spares come from ballsLeft only (2): the two extra balls on the table do not count.
    expect(world.game.winBonus).toMatchObject({ ball, base: 50000, spareBalls: 2, spares: 50000, total: ball + 100000 });
    expect(world.game.score).toBe(before + ball + 100000);
  });

  it('a ball through a door on level 1 is paid its tally x 1 and the next level starts with an empty tally', () => {
    const world = new World();
    world.game.status = 'playing';
    world.forceDoorOpen();
    const ball = world.balls[0]!;
    for (let i = 0; i < 4; i++) world.shot('bumper', '0', ball);
    const before = world.game.score;
    world.endBall(ball, 'door');
    expect(world.game.score).toBe(before + 4 * BALL_BONUS.bumper * LEVELS[0]!.multiplier);
    world.takeEvents();
    for (let i = 0; i < 200; i++) world.step(NO_CONTROLS);
    expect(world.game.level).toBe(1);
    const after = world.game.score;
    world.endBall(world.balls[0]!, 'drain');
    expect(world.game.score).toBe(after);
  });
});

describe('the count-up', () => {
  const bonus = { ball: 2700, base: 50000, spareBalls: 2, spares: 50000, total: 102700 };

  it('fills the three rows one after the other into the total, and always shows "Spare balls × 0"', () => {
    const start = WIN_COUNT.delayMs;
    expect(winCountView(bonus, 0).rows.map((r) => r.points)).toEqual([null, null, null]);
    const mid = winCountView(bonus, start + WIN_COUNT.countMs * 0.5);
    expect(mid.shown).toBe(51350);
    expect(mid.rows.map((r) => r.points)).toEqual([2700, 48650, null]);
    const end = winCountView(bonus, start + WIN_COUNT.countMs);
    expect(end).toMatchObject({ shown: 102700, done: true });
    expect(end.rows.map((r) => r.label)).toEqual(['Ball bonus', 'Win bonus', 'Spare balls × 2']);
    expect(end.rows.map((r) => r.points)).toEqual([2700, 50000, 50000]);

    const none = winCountView({ ball: 0, base: 50000, spareBalls: 0, spares: 0, total: 50000 }, start + WIN_COUNT.countMs);
    expect(none.rows.map((r) => [r.label, r.points])).toEqual([['Ball bonus', 0], ['Win bonus', 50000], ['Spare balls × 0', 0]]);
  });

  /** A fake input: Enter and the card keys are pressed by the test. */
  const fakeInput = () => {
    const pressed = new Set<string>();
    const typed: string[] = [];
    const input: EntryInput = { textEntry: false, takePress: (c) => pressed.delete(c), takeTyped: () => typed.splice(0) };
    return { input, press: (c: string) => pressed.add(c), pressed };
  };
  const wonGame = (score: number) => {
    const s = finalState(3);
    s.score = score;
    win(s, 0);
    return s;
  };

  it('holds the board back, ticks, and one press does only one thing', () => {
    const table: Entry[] = [];
    const saved: Entry[][] = [];
    const store: ScoreStore = { loadScores: () => table, saveScores: (t) => void saved.push([...t]), loadInitials: () => null, saveInitials: () => undefined };
    const board = new ScoreBoard(store, () => '2026-12-08');
    const count = new WinCount();
    const k = fakeInput();
    const game = wonGame(0);
    let t = 10_000;
    const frame = (taps: ('none')[] = []) => {
      const holding = count.update(game, k.input, taps, t);
      const go = holding ? false : board.update(game, k.input, taps, t);
      t += 16;
      return { holding, go };
    };

    // The board does not begin while counting: no initials, no entry.
    for (let i = 0; i < 10; i++) expect(frame().holding).toBe(true);
    expect(board.phase).toBe('idle');
    expect(k.input.textEntry).toBe(false);

    // A press inside the guard does nothing.
    k.press('Enter');
    frame();
    expect(count.phase).toBe('counting');

    // Let it run: ticks sound (once each), bonusDone last.
    const events: GameEvent[] = count.takeEvents();
    while (count.phase === 'counting') {
      frame();
      events.push(...count.takeEvents());
    }
    expect(events.filter((e) => e === 'bonusTick')).toHaveLength(WIN_COUNT.ticks - 1);
    expect(events.at(-1)).toBe('bonusDone');
    expect(count.phase).toBe('done');
    expect(board.phase).toBe('idle');

    // One press at the end goes on (and nothing else); the next frame the board has the card.
    t += WIN_COUNT.continueLockMs;
    k.press('Enter');
    expect(frame().holding).toBe(true);
    expect(count.phase).toBe('released');
    expect(board.phase).toBe('idle');
    const first = frame();
    expect(first.holding).toBe(false);
    // The table was empty, so the win qualifies: initials are asked, and that same press did not save.
    expect(board.phase).toBe('entering');
    expect(first.go).toBe(false);
    expect(saved).toHaveLength(0);
  });

  it('a press skips the count to its end, and only that', () => {
    const count = new WinCount();
    const k = fakeInput();
    const game = wonGame(0);
    let t = 5000;
    count.update(game, k.input, [], t);
    t += WIN_COUNT.skipLockMs + 10;
    k.press('Enter');
    expect(count.update(game, k.input, [], t)).toBe(true);
    expect(count.phase).toBe('done');
    expect(count.takeEvents()).toEqual(['bonusDone']);
    expect(count.view(game)!.shown).toBe(game.winBonus!.total);
    // The same press is gone; the card waits for another.
    t += WIN_COUNT.continueLockMs + 10;
    expect(count.update(game, k.input, [], t)).toBe(true);
    expect(count.phase).toBe('done');
  });

  it('a tap on the card works like Enter; a tap on a button or the flippers does not', () => {
    const count = new WinCount();
    const k = fakeInput();
    const game = wonGame(0);
    let t = 0;
    count.update(game, k.input, [], t);
    t += WIN_COUNT.skipLockMs + 10;
    count.update(game, k.input, ['left', 'pickHard'] as never, t);
    expect(count.phase).toBe('counting');
    count.update(game, k.input, ['none'], t + 16);
    expect(count.phase).toBe('done');
  });

  it('goes on by itself after the rest time, and a restart resets it', () => {
    const count = new WinCount();
    const k = fakeInput();
    const game = wonGame(0);
    count.update(game, k.input, [], 0);
    count.update(game, k.input, [], WIN_COUNT.delayMs + WIN_COUNT.countMs + 100);
    expect(count.phase).toBe('done');
    count.update(game, k.input, [], WIN_COUNT.delayMs + WIN_COUNT.countMs + 100 + WIN_COUNT.restMs);
    expect(count.phase).toBe('released');
    restart(game);
    expect(count.update(game, k.input, [], 99999)).toBe(false);
    expect(count.phase).toBe('off');
  });

  it('keys pressed during the count do not act on the card later', () => {
    const count = new WinCount();
    const k = fakeInput();
    const game = wonGame(0);
    count.update(game, k.input, [], 0);
    k.press('KeyE');
    k.press('Tab');
    k.press('Digit3');
    count.update(game, k.input, [], 16);
    expect(k.pressed.size).toBe(0);
  });

  it('a win that only makes the top 10 because of the bonus asks for initials, and the saved entry holds the bonus', () => {
    // A full table whose lowest score is above the game's score without the bonus.
    const table: Entry[] = Array.from({ length: 10 }, (_, i) => ({ initials: 'AAA', score: 70000 - i * 1000, level: 2, won: false, date: '2026-01-01' }));
    let stored = table;
    const store: ScoreStore = { loadScores: () => [...stored], saveScores: (t) => void (stored = [...t]), loadInitials: () => null, saveInitials: () => undefined };
    const board = new ScoreBoard(store, () => '2026-12-08');
    const game = finalState(2);
    game.score = 5000; // would not qualify on its own
    win(game, 270);
    expect(game.score).toBe(5000 + 270 + 50000 + 25000);
    const k = fakeInput();
    board.update(game, k.input, [], 1000);
    expect(board.phase).toBe('entering');
    k.press('Enter');
    board.update(game, k.input, [], 1000 + ENTRY_LOCK_MS + 1);
    expect(board.phase).toBe('saved');
    expect(stored.find((e) => e.score === game.score)).toMatchObject({ won: true, level: FINAL_LEVEL });
    expect(stored).toHaveLength(10);
  });
});
