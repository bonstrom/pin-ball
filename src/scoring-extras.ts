/**
 * Scoring extras (issue 1d): the skill shot, combos and the end-of-ball bonus, as one feature.
 * The rules live in the pure modules `src/skill-shot.ts`, `src/combo.ts` and `src/bonus.ts`; this
 * file connects them to the `World` hooks and keeps the state the renderer reads
 * (`src/render/scoring-extras.ts`) through `scoringExtras(world)`.
 *
 * Only shots made by a ball count (`onShot`'s `ball` is not null): the magic sparkle wins no
 * skill shot, makes no combo and adds nothing to the ball bonus.
 */
import { bonusBase, bonusLines, countShot, countUp, emptyTally, takeTally, type BonusLine, type Tally } from './bonus';
import { comboPoints, comboShot, isComboKind, newChain, resetChain, type ComboChain } from './combo';
import { BALL_BONUS, COMBO, PHYSICS, PLUNGER, TABLE } from './config';
import type { Feature } from './features';
import { scoreMultiplier, type Source } from './scoring';
import { closeSkillShot, hitLane, isOpen, NO_SKILL_SHOT, offerSkillShot, updateSkillShot, type SkillShot } from './skill-shot';
import type { Ball, BallEndReason, GameEvent, World } from './world';

/** A short message in the popup slot. `at` and `ms` are in world time. */
export interface Banner {
  kind: 'skillShot' | 'combo' | 'ballBonus';
  text: string;
  at: number;
  ms: number;
}

/** A count-up card in the popup slot. `total` is already in the score; the card only shows it. */
export interface BonusCount {
  title: string;
  lines: BonusLine[];
  /** The multiplier the base points were paid at (shown as "× N"). */
  multiplier: number;
  total: number;
  /** World time the count started. */
  at: number;
  /** Shown while the world holds the serve (ends when the serve comes or is skipped); else for `BALL_BONUS.holdMs`. */
  held: boolean;
  /** Ticks already sounded. */
  ticks: number;
}

export interface ScoringExtras {
  /** Balls served this game (not counting ball-saver re-serves): picks the lit lane. */
  serves: number;
  /** The ball the skill shot is offered to. */
  servedBall: Ball | null;
  skill: SkillShot;
  chain: ComboChain;
  /** The ball bonus tally of the current turn. */
  tally: Tally;
  banner: Banner | null;
  count: BonusCount | null;
}

const states = new WeakMap<World, ScoringExtras>();

/** The scoring-extras state of `world` (made on first use). */
export function scoringExtras(world: World): ScoringExtras {
  let state = states.get(world);
  if (!state) {
    state = { serves: 0, servedBall: null, skill: { ...NO_SKILL_SHOT }, chain: newChain(), tally: emptyTally(), banner: null, count: null };
    states.set(world, state);
  }
  return state;
}

const SKILL_BANNER_MS = 1800;
const BALL_BONUS_BANNER_MS = 1800;
/** The bonus must not fill the magic meter: `Source` only decides that, and only 'ball' fills it. */
const NO_METER: Source = 'bullet';

/** True while a ball sits in the plunger lane at rest height (the same test as `World.ballOnPlunger`). */
function restsOnPlunger(ball: Ball): boolean {
  const { x, y } = ball.body.position;
  return x > TABLE.laneWallX && y > PLUNGER.restY - PHYSICS.ballRadius - 20;
}

function banner(world: World, kind: Banner['kind'], text: string, ms: number): void {
  scoringExtras(world).banner = { kind, text, at: world.time, ms };
}

/**
 * Shows a count-up card for `total` points (already paid). `held`: it lasts as long as the world
 * holds the serve. Issue 3c can call this for its own lines.
 */
export function startBonusCount(world: World, title: string, lines: BonusLine[], multiplier: number, total: number, held: boolean): void {
  scoringExtras(world).count = { title, lines, multiplier, total, at: world.time, held, ticks: 0 };
}

/**
 * Pays the ball bonus of the current tally (base × every multiplier, through `scorePoints`, so it
 * counts towards the door and the high score) and clears the tally. Returns the card lines and
 * the points paid. Nothing is paid for an empty tally.
 */
export function payBallBonus(world: World): { lines: BonusLine[]; multiplier: number; points: number } {
  const tally = takeTally(scoringExtras(world).tally);
  const base = bonusBase(tally);
  const multiplier = scoreMultiplier(world.game, world.multipliers);
  if (base === 0) return { lines: [], multiplier, points: 0 };
  const { points } = world.scorePoints(base, NO_METER, 'ballBonus');
  return { lines: bonusLines(tally), multiplier, points };
}

function onBallServed(world: World, ball: Ball, saved: boolean): void {
  const s = scoringExtras(world);
  resetChain(s.chain);
  s.skill = offerSkillShot(s.serves, world.table.rollovers.length, saved);
  if (!saved) s.serves += 1;
  s.servedBall = ball;
}

function onStep(world: World): void {
  const s = scoringExtras(world);
  if (isOpen(s.skill)) {
    const ball = s.servedBall;
    if (!ball || ball.state !== 'live' || !world.balls.includes(ball)) closeSkillShot(s.skill);
    else updateSkillShot(s.skill, world.time, restsOnPlunger(ball), ball.flipped);
  }
  const count = s.count;
  if (count) {
    const elapsed = world.time - count.at;
    const now = countUp(count.total, elapsed);
    if (now.ticks > count.ticks) {
      count.ticks = now.ticks;
      world.emit(now.done ? 'bonusDone' : 'bonusTick');
    }
    if (count.held ? !world.serveHeld : elapsed > BALL_BONUS.holdMs) s.count = null;
  }
}

function onShot(world: World, kind: string, id: string, ball: Ball | null): void {
  // Bullet hits (ball === null) count for none of the extras.
  if (!ball) return;
  const s = scoringExtras(world);
  countShot(s.tally, kind);

  if (kind === 'rollover' && ball === s.servedBall && hitLane(s.skill, Number(id), world.time, ball.flipped)) {
    world.score('skillShot');
    world.emit('skillShot');
    banner(world, 'skillShot', 'SKILL SHOT!', SKILL_BANNER_MS);
    world.shot('skillShot', '', ball);
  }

  if (isComboKind(kind)) {
    const step = comboShot(s.chain, world.time);
    const points = comboPoints(step);
    if (points > 0) {
      world.scorePoints(points, 'ball', 'combo');
      world.emit(`combo${step}` as GameEvent);
      banner(world, 'combo', `COMBO ×${step}`, COMBO.windowMs);
      // The id is the step, so missions can ask for "a 3-combo".
      world.shot('combo', String(step), ball);
    }
  }
}

function onBallEnd(world: World, _ball: Ball, reason: BallEndReason): void {
  const s = scoringExtras(world);
  closeSkillShot(s.skill);
  resetChain(s.chain);
  if (reason === 'star') {
    // Not paid here: `win()` adds it with the win bonus and the card shows it as the "Ball bonus"
    // line (issue 3c). Multiplied by the level only, as the rules say ("x 6 on Nova"): no named
    // multiplier, so a multiball's x2 does not double it. (The multiball feature ends its x2 in its
    // own `onBallEnd`, which runs before this one, so a door's bonus is level-only too.)
    const tally = takeTally(s.tally);
    world.winBallBonus = bonusBase(tally) * scoreMultiplier(world.game);
    return;
  }
  const lastBall = world.game.ballsLeft <= 1;
  const { lines, multiplier, points } = payBallBonus(world);
  if (points === 0) return;
  if (reason === 'drain') {
    // The last ball's bonus is in the score before game over; the game-over card shows it.
    if (lastBall) return;
    world.holdServe(BALL_BONUS.holdMs);
    startBonusCount(world, 'BALL BONUS', lines, multiplier, points, true);
  } else {
    // Door: paid at the multiplier of the level being left; the level change is not delayed.
    banner(world, 'ballBonus', `BALL BONUS +${points.toLocaleString('en-US')}`, BALL_BONUS_BANNER_MS);
  }
}

function onBuildLevel(world: World): void {
  const s = scoringExtras(world);
  // A new game starts the lane rotation again.
  if (world.game.level === 0 && world.game.score === 0) s.serves = 0;
  s.tally = emptyTally();
  resetChain(s.chain);
  s.count = null;
}

export const scoringExtrasFeature: Feature = { onBuildLevel, onBallServed, onStep, onShot, onBallEnd };

/** Dev `?bonus=N`: a count-up card for N points (not added to the score), shown for `BALL_BONUS.holdMs`. */
export function showBonusDemo(world: World, points: number): void {
  startBonusCount(world, 'BALL BONUS', [{ label: 'Bonus', detail: `${points} × 1`, points }], 1, points, false);
}
