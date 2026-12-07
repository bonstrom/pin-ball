import { addCharge, type Charge } from './charge';
import { POINTS } from './config';
import { addScore, type GameState } from './game-state';

export type Source = 'ball' | 'bullet';
export type ScoreKind = keyof typeof POINTS;

export interface ScoreContext {
  game: GameState;
  charge: Charge;
}

/** Adds points for a hit. Only the ball fills the charge meter. */
export function award(ctx: ScoreContext, source: Source, kind: ScoreKind): void {
  if (ctx.game.status === 'gameOver') return;
  addScore(ctx.game, POINTS[kind]);
  if (source === 'ball') addCharge(ctx.charge, POINTS[kind]);
}

/** Which drop targets are knocked down. */
export interface TargetBank {
  down: boolean[];
}

export function createTargetBank(size: number): TargetBank {
  return { down: new Array<boolean>(size).fill(false) };
}

export function isBankComplete(bank: TargetBank): boolean {
  return bank.down.every(Boolean);
}

export function resetBank(bank: TargetBank): void {
  bank.down.fill(false);
}

/**
 * Knocks down a target, awarding its points and, if it was the last one, the bank bonus.
 * The caller resets the bank (after a short delay) once it is complete.
 */
export function hitTarget(
  ctx: ScoreContext,
  bank: TargetBank,
  source: Source,
  index: number,
): { scored: boolean; completed: boolean } {
  if (bank.down[index]) return { scored: false, completed: false };
  bank.down[index] = true;
  award(ctx, source, 'target');
  const completed = isBankComplete(bank);
  if (completed) award(ctx, source, 'bankBonus');
  return { scored: true, completed };
}
