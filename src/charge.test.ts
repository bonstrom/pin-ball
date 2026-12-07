import { describe, expect, it } from 'vitest';
import { addCharge, consume, createCharge, isFull } from './charge';

describe('charge meter', () => {
  it('fills up to the threshold and no further', () => {
    const c = createCharge(1000);
    addCharge(c, 400);
    expect(c.value).toBe(400);
    expect(isFull(c)).toBe(false);
    addCharge(c, 900);
    expect(c.value).toBe(1000);
    expect(isFull(c)).toBe(true);
  });

  it('consume empties a full meter', () => {
    const c = createCharge(1000);
    addCharge(c, 1000);
    expect(consume(c)).toBe(true);
    expect(c.value).toBe(0);
  });

  it('cannot fire when not full', () => {
    const c = createCharge(1000);
    addCharge(c, 999);
    expect(consume(c)).toBe(false);
    expect(c.value).toBe(999);
  });
});
