/**
 * Combo rules (issue 1d), pure. A combo shot is a shot whose kind is in `COMBO.kinds`. Each one
 * within `COMBO.windowMs` of the one before adds a step, up to `COMBO.maxStep` (it then stays
 * there); a slower one starts again at 1. Steps 2 and up pay `POINTS.combo × step`.
 */
import { COMBO, POINTS } from './config';

export interface ComboChain {
  /** Steps in the current chain; 0 = none yet. */
  step: number;
  /** World time of the last combo shot. */
  lastAt: number;
}

export const newChain = (): ComboChain => ({ step: 0, lastAt: -Infinity });

/** True for the kinds that count as combo shots. Unknown kinds never do. */
export function isComboKind(kind: string, kinds: readonly string[] = COMBO.kinds): boolean {
  return kinds.includes(kind);
}

/** Records a combo shot at `time` and returns the new step (1 = the chain starts here). */
export function comboShot(chain: ComboChain, time: number): number {
  chain.step = chain.step > 0 && time - chain.lastAt <= COMBO.windowMs ? Math.min(COMBO.maxStep, chain.step + 1) : 1;
  chain.lastAt = time;
  return chain.step;
}

/** Base points for reaching `step` (0 for a lone shot). */
export function comboPoints(step: number): number {
  return step >= 2 ? POINTS.combo * step : 0;
}

/** 1 just after a combo shot, falling to 0 when the window for the next one closes. */
export function comboTimeLeft(chain: ComboChain, time: number): number {
  if (chain.step === 0) return 0;
  return Math.max(0, Math.min(1, 1 - (time - chain.lastAt) / COMBO.windowMs));
}

export function resetChain(chain: ComboChain): void {
  chain.step = 0;
  chain.lastAt = -Infinity;
}
