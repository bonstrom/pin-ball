/**
 * Issue 5a: a whole game, scripted. On each difficulty a world plays through all six tables: on
 * every table a mission is completed, the pony's special goes off, mission 3 starts a multiball,
 * and a ball is put through the open door (`forceDoorOpen`); on Nova the ball hits the star. The
 * game must end `won`, with a score that is every award plus the win bonus, and one high-score
 * entry, on the table of the difficulty played.
 */
import { describe, expect, it } from 'vitest';
import { TABLE, WIN_BONUS } from './config';
import { DIFFICULTY_IDS, type Difficulty } from './difficulty';
import type { Feature } from './features';
import { FEATURES } from './features/index';
import { setDifficulty } from './game-state';
import type { Entry } from './high-scores';
import { FINAL_LEVEL, LEVELS } from './levels';
import { activeMission, finishNextMission, missionPlay, startOnMission } from './missions-feature';
import { ENTRY_LOCK_MS, ScoreBoard, type EntryInput, type ScoreStore } from './score-board';
import { butterfliesOf, butterflyPosition } from './specials/butterflies';
import { triggerSpecial } from './specials/index';
import { place } from './specials/testing';
import { DOOR } from './table';
import { NO_CONTROLS, TRANSITION_MS, World, type Controls, type GameEvent } from './world';

/** The shot kinds and events each table's special makes, in level order. */
const SPECIAL_SIGNS: string[][] = [['butterfly'], ['appleDrop', 'apple'], ['balloon'], ['prism'], ['gust'], ['magnet']];

/** Flips whichever flipper has a live ball coming down over it (the autoplay bot's rule). */
function flips(world: World): Controls {
  const c: Controls = { ...NO_CONTROLS };
  for (const { body, state } of world.balls) {
    if (state !== 'live') continue;
    const { x, y } = body.position;
    if (y > 745 && y < 815 && body.velocity.y > -0.3 && x > 145 && x < 410) c[x < TABLE.centerX ? 'left' : 'right'] = true;
  }
  return c;
}

/** Keeps the game going: a drained ball is put back in play (the run is about the path, not the drains). */
function keepPlaying(world: World): void {
  if (world.transition) return;
  if (world.game.status === 'ready' || world.game.status === 'gameOver') {
    world.game.status = 'playing';
    world.game.ballsLeft = Math.max(world.game.ballsLeft, 1);
    const ball = world.balls[0]!;
    if (ball.state === 'live') place(ball, { x: 300, y: 420 }, { x: 0, y: -6 });
  }
}

function runFrames(world: World, frames: number, until?: () => boolean): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    world.step(flips(world));
    events.push(...world.takeEvents());
    if (until?.()) break;
  }
  return events;
}

function stubStore() {
  const tables: Record<Difficulty, Entry[]> = { easy: [], normal: [], hard: [] };
  const store: ScoreStore = {
    loadScores: (d) => structuredClone(tables[d]),
    saveScores: (t, d) => void (tables[d] = structuredClone([...t])),
    loadInitials: () => null,
    saveInitials: () => undefined,
  };
  return { tables, store };
}

describe('a whole game through all six tables (issue 5a)', () => {
  it.each(DIFFICULTY_IDS)('%s: missions, a multiball and every special on the way, then the star: won, score adds up, one high-score entry', (difficulty) => {
    // Every award the features hear about, summed: the score must be exactly this plus the win bonus.
    let awarded = 0;
    const counter: Feature = { onScore: (_w, _kind, points) => void (awarded += points) };
    const world = new World(0, [...FEATURES, counter]);
    expect(setDifficulty(world.game, difficulty, 0)).toBe(true);
    world.game.status = 'playing';
    place(world.balls[0]!, { x: 300, y: 420 }, { x: 0, y: -6 });

    for (let level = 0; level <= FINAL_LEVEL; level++) {
      expect(world.game.level, 'level').toBe(level);
      keepPlaying(world);
      const ball = () => world.balls.find((b) => b.state === 'live') ?? world.balls[0]!;

      // 1. Mission 1, finished by one shot of its kind: points paid, mission 2 is next.
      const before = world.game.score;
      const first = activeMission(world)!;
      expect(first.award).toBe('points');
      finishNextMission(world);
      world.shot(first.goal.kind, first.goal.id ?? '', ball());
      expect(missionPlay(world).state.index, `${LEVELS[level]!.pony} mission 1`).toBe(1);
      expect(world.game.score).toBeGreaterThan(before);

      // 2. The pony's special goes off and does its thing (a shot or an event of its kind).
      const signs = SPECIAL_SIGNS[level]!;
      const seen = () => signs.some((kind) => Object.values(world.shots[kind] ?? {}).some((n) => n > 0));
      const flies = butterfliesOf(world);
      if (flies) {
        const spec = flies.spec;
        place(ball(), butterflyPosition(spec, 0, world.time + 2));
      } else {
        triggerSpecial(world);
      }
      let fired = false;
      for (let i = 0; i < 900 && !fired; i++) {
        world.game.levelScore = 0; // the door stays shut until the run opens it
        keepPlaying(world);
        const events = runFrames(world, 1);
        fired = seen() || events.some((e) => signs.includes(e));
      }
      expect(fired, `${LEVELS[level]!.pony}'s special`).toBe(true);

      // 3. Mission 3 starts the multiball (as soon as a ball is in play).
      keepPlaying(world);
      startOnMission(world, 3);
      const third = activeMission(world)!;
      expect(third.award).toBe('multiball');
      finishNextMission(world);
      world.shot(third.goal.kind, third.goal.id ?? '', ball());
      runFrames(world, 120, () => {
        keepPlaying(world);
        return world.multiballActive && world.balls.length > 1;
      });
      expect(world.multiballActive, `${LEVELS[level]!.pony} multiball`).toBe(true);
      expect(world.balls.length).toBeGreaterThan(1);

      // 4. Through the door, or on Nova into the star.
      world.forceDoorOpen();
      for (const b of world.balls) b.flipped = true;
      // A live ball on the table's own layer (not one held by a saucer, waiting on the plunger or on a rail).
      runFrames(world, 120, () => world.balls.some((b) => b.state === 'live' && b.layer === 'lower'));
      const first0 = world.balls.find((b) => b.state === 'live' && b.layer === 'lower')!;
      expect(first0).toBeDefined();
      if (level < FINAL_LEVEL) {
        place(first0, { x: DOOR.x, y: 70 }, { x: 0, y: -14 });
        runFrames(world, 30, () => world.transition !== null);
        expect(world.transition, `${LEVELS[level]!.pony} door`).toMatchObject({ toLevel: level + 1 });
        runFrames(world, Math.ceil(TRANSITION_MS / (1000 / 60)) + 2);
        expect(world.game.level).toBe(level + 1);
        expect(world.balls).toHaveLength(1);
        expect(world.multiballActive).toBe(false);
      } else {
        expect(world.finalTarget).not.toBeNull();
        const scoreBefore = world.game.score;
        const spares = Math.max(0, world.game.ballsLeft - 1);
        const { x, y } = DOOR.finalTarget;
        place(first0, { x, y: y + 60 }, { x: 0, y: -12 });
        runFrames(world, 30, () => world.game.status === 'won');
        expect(world.game.status).toBe('won');
        const bonus = world.game.winBonus!;
        expect(bonus).toMatchObject({ base: WIN_BONUS.base, spareBalls: spares, spares: WIN_BONUS.perSpareBall * spares });
        expect(bonus.total).toBe(bonus.ball + WIN_BONUS.base + WIN_BONUS.perSpareBall * spares);
        expect(world.game.score).toBe(scoreBefore + bonus.total);
      }
    }

    // The score is every award plus the win bonus, nothing lost or counted twice.
    const game = world.game;
    expect(game.score).toBe(awarded + game.winBonus!.total);
    expect(game.highScore).toBe(game.score);
    expect(game.difficulty).toBe(difficulty);

    // The high-score table: one entry, on the tab of the difficulty played.
    const { tables, store } = stubStore();
    const board = new ScoreBoard(store, () => '2026-12-08');
    const pressed = new Set<string>();
    const input: EntryInput = { textEntry: false, takePress: (code) => pressed.delete(code), takeTyped: () => [] };
    let t = 1000;
    board.update(game, input, [], t);
    expect(board.phase).toBe('entering');
    expect(board.tab).toBe(difficulty);
    t += ENTRY_LOCK_MS;
    pressed.add('Enter');
    board.update(game, input, [], t);
    expect(board.phase).toBe('saved');
    for (const d of DIFFICULTY_IDS) expect(tables[d], d).toHaveLength(d === difficulty ? 1 : 0);
    expect(tables[difficulty][0]).toMatchObject({ score: game.score, level: FINAL_LEVEL, won: true });
  }, 60_000);
});
