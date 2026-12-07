import { describe, expect, it } from 'vitest';
import { createCharge } from './charge';
import { createGameState } from './game-state';
import { award, createTargetBank, hitTarget, resetBank, type ScoreKind } from './scoring';

const context = () => ({ game: createGameState(), charge: createCharge(100000) });

describe('scoring', () => {
  const values: [ScoreKind, number][] = [
    ['bumper', 100],
    ['slingshot', 10],
    ['target', 250],
    ['bankBonus', 1000],
    ['rollover', 50],
  ];

  it.each(values)('%s is worth %i', (kind, points) => {
    const ctx = context();
    award(ctx, 'ball', kind);
    expect(ctx.game.score).toBe(points);
    expect(ctx.charge.value).toBe(points);
  });

  it('bullet hits add points but not charge', () => {
    const ctx = context();
    for (const [kind] of values) award(ctx, 'bullet', kind);
    expect(ctx.game.score).toBe(1410);
    expect(ctx.charge.value).toBe(0);
  });

  it('awards the bank bonus on the last target only', () => {
    const ctx = context();
    const bank = createTargetBank(4);
    for (const i of [0, 1, 2]) expect(hitTarget(ctx, bank, 'ball', i).completed).toBe(false);
    expect(ctx.game.score).toBe(750);
    expect(hitTarget(ctx, bank, 'ball', 3).completed).toBe(true);
    expect(ctx.game.score).toBe(2000);
    resetBank(bank);
    expect(hitTarget(ctx, bank, 'ball', 0).scored).toBe(true);
  });

  it('does not score a target that is already down', () => {
    const ctx = context();
    const bank = createTargetBank(2);
    hitTarget(ctx, bank, 'ball', 0);
    expect(hitTarget(ctx, bank, 'ball', 0).scored).toBe(false);
    expect(ctx.game.score).toBe(250);
  });
});
