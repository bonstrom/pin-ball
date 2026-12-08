import { describe, expect, it } from 'vitest';
import { comboPoints, comboShot, comboTimeLeft, isComboKind, newChain, resetChain } from './combo';
import { COMBO, POINTS } from './config';

describe('combos', () => {
  it('counts banks and the shot kinds of issues 1a and 1b; other kinds never combo', () => {
    for (const kind of ['bank', 'ramp', 'saucer', 'spinnerStart', 'mover']) expect(isComboKind(kind), kind).toBe(true);
    for (const kind of ['bumper', 'target', 'rollover', 'slingshot', 'spinner', 'combo', 'skillShot', 'nonsense']) {
      expect(isComboKind(kind), kind).toBe(false);
    }
    expect(isComboKind('bumper', ['bumper'])).toBe(true);
  });

  it('shots within the window step up to the cap and stay there', () => {
    const chain = newChain();
    const steps = [0, 1000, 2000, 3000, 4000, 5000].map((t) => comboShot(chain, t));
    expect(steps).toEqual([1, 2, 3, 4, 5, 5]);
    expect(COMBO.maxStep).toBe(5);
  });

  it('a shot after the window starts a new chain; exactly at the window still counts', () => {
    const chain = newChain();
    comboShot(chain, 0);
    expect(comboShot(chain, COMBO.windowMs)).toBe(2);
    expect(comboShot(chain, 2 * COMBO.windowMs + 1)).toBe(1);
    resetChain(chain);
    expect(comboShot(chain, 2 * COMBO.windowMs + 2)).toBe(1);
  });

  it('pays 250 × step from step 2 on', () => {
    expect([1, 2, 3, 4, 5].map(comboPoints)).toEqual([0, 500, 750, 1000, 1250]);
    expect(comboPoints(2)).toBe(2 * POINTS.combo);
  });

  it('the timer runs down over the window', () => {
    const chain = newChain();
    expect(comboTimeLeft(chain, 0)).toBe(0);
    comboShot(chain, 1000);
    expect(comboTimeLeft(chain, 1000)).toBe(1);
    expect(comboTimeLeft(chain, 1000 + COMBO.windowMs / 2)).toBeCloseTo(0.5);
    expect(comboTimeLeft(chain, 1000 + COMBO.windowMs * 2)).toBe(0);
  });
});
