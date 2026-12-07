import { describe, expect, it } from 'vitest';
import { aimVelocity, createAim, pressSpace, releaseSpace, rotateAim } from './aim';

const MAX = (75 * Math.PI) / 180;

describe('aim', () => {
  it('is not entered when the meter is not full', () => {
    const aim = createAim();
    pressSpace(aim, false);
    expect(aim.active).toBe(false);
    expect(releaseSpace(aim)).toBeNull();
  });

  it('rotates left for -1 and right for +1', () => {
    const aim = createAim();
    pressSpace(aim, true);
    rotateAim(aim, -1, 0.1);
    expect(aim.angle).toBeLessThan(0);
    expect(aimVelocity(aim.angle, 10).x).toBeLessThan(0);
    rotateAim(aim, 1, 0.3);
    expect(aim.angle).toBeGreaterThan(0);
    expect(aimVelocity(aim.angle, 10).y).toBeLessThan(0);
  });

  it('clamps at ±75°', () => {
    const aim = createAim();
    pressSpace(aim, true);
    rotateAim(aim, 1, 100);
    expect(aim.angle).toBeCloseTo(MAX);
    rotateAim(aim, -1, 100);
    expect(aim.angle).toBeCloseTo(-MAX);
  });

  it('release returns the angle once and recentres next time', () => {
    const aim = createAim();
    pressSpace(aim, true);
    rotateAim(aim, 1, 0.2);
    expect(releaseSpace(aim)).toBeGreaterThan(0);
    expect(releaseSpace(aim)).toBeNull();
    pressSpace(aim, true);
    expect(aim.angle).toBe(0);
  });
});
