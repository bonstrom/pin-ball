/**
 * Issue 3a: the mission sets are valid data for all six tables, and every element a goal names
 * exists on its table, so a later layout change cannot silently break a mission.
 */
import { describe, expect, it } from 'vitest';
import { COMBO } from './config';
import { LAYOUTS } from './layouts';
import { LEVELS } from './levels';
import { MISSION_SETS } from './mission-sets';
import { GOAL_KINDS, MAX_TITLE, MISSIONS_PER_SET, type Goal } from './missions';
import { litSpots } from './render/missions';
import { World } from './world';

/** The element ids a shot of `kind` can carry on table `level` (as `world.shot` reports them). */
function idsOn(level: number, kind: Goal['kind']): string[] | null {
  const layout = LAYOUTS[level]!;
  const indices = (n: number) => Array.from({ length: n }, (_, i) => String(i));
  switch (kind) {
    case 'ramp':
      return (layout.ramps ?? []).map((r) => r.id);
    case 'spinner':
      return (layout.spinners ?? []).map((s) => s.id);
    case 'saucer':
      return (layout.saucers ?? []).map((s) => s.id);
    case 'mover':
      return (layout.movers ?? []).map((m) => m.id);
    case 'bank':
      return indices(layout.targetBanks.length);
    case 'bumper':
      return indices(layout.bumpers.length);
    case 'rollover':
      return indices(layout.rollovers.length);
    case 'combo':
      return Array.from({ length: COMBO.maxStep - 1 }, (_, i) => String(i + 2));
    case 'skillShot':
      return null;
  }
}

describe('mission sets (issue 3a)', () => {
  it('has three missions for each of the six ponies', () => {
    expect(MISSION_SETS).toHaveLength(LEVELS.length);
    for (const set of MISSION_SETS) expect(set).toHaveLength(MISSIONS_PER_SET);
  });

  it('titles are short (they fit the HUD slot) and distinct', () => {
    const titles = MISSION_SETS.flat().map((m) => m.title);
    for (const title of titles) {
      expect(title.length, title).toBeGreaterThan(0);
      expect(title.length, title).toBeLessThanOrEqual(MAX_TITLE);
    }
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('missions 1 and 2 award points, mission 3 the multiball', () => {
    for (const set of MISSION_SETS) expect(set.map((m) => m.award)).toEqual(['points', 'points', 'multiball']);
  });

  it('every goal is a known kind with a whole count of at least 1', () => {
    for (const m of MISSION_SETS.flat()) {
      expect(GOAL_KINDS, m.title).toContain(m.goal.kind);
      expect(Number.isInteger(m.goal.count) && m.goal.count >= 1, m.title).toBe(true);
    }
  });

  it('every element a goal names exists on that table, and every kind it asks for is on the table', () => {
    MISSION_SETS.forEach((set, level) => {
      for (const { title, goal } of set) {
        const ids = idsOn(level, goal.kind);
        const where = `${LEVELS[level]!.pony}: ${title}`;
        if (ids === null) {
          expect(goal.id, where).toBeUndefined();
          continue;
        }
        expect(ids.length, `${where} (${goal.kind} on the table)`).toBeGreaterThan(0);
        if (goal.id !== undefined) expect(ids, where).toContain(goal.id);
      }
    });
  });

  it('every mission lights at least one shot on its built table', () => {
    MISSION_SETS.forEach((set, level) => {
      const world = new World();
      world.jumpToLevel(level);
      for (const { title, goal } of set) expect(litSpots(world, goal).length, `${LEVELS[level]!.pony}: ${title}`).toBeGreaterThan(0);
    });
  });

  it('every kind a mission can ask for lights its elements (also kinds no set uses yet)', () => {
    const worlds = LEVELS.map((_, level) => {
      const world = new World();
      world.jumpToLevel(level);
      return world;
    });
    for (const kind of GOAL_KINDS) {
      const lit = worlds.map((w) => litSpots(w, { kind, count: 1 }).length);
      expect(Math.max(...lit), kind).toBeGreaterThan(0);
    }
    // A named element lights only itself: one bumper, one rollover, one of Crystal's two banks.
    expect(litSpots(worlds[0]!, { kind: 'bumper', id: '1', count: 1 })).toHaveLength(1);
    expect(litSpots(worlds[0]!, { kind: 'rollover', id: '0', count: 1 })).toHaveLength(1);
    expect(litSpots(worlds[3]!, { kind: 'bank', id: '1', count: 1 })).toHaveLength(3);
    expect(litSpots(worlds[3]!, { kind: 'ramp', id: 'right-ramp', count: 1 })).toHaveLength(1);
  });

  it('gets harder by level: the later tables name their elements or ask for combos', () => {
    for (const level of [3, 4, 5]) {
      const named = MISSION_SETS[level]!.filter((m) => m.goal.id !== undefined || m.goal.kind === 'combo');
      expect(named.length, LEVELS[level]!.pony).toBeGreaterThanOrEqual(2);
    }
    // The finale: a 3-combo goal and a named ramp ×3, as the design's guide asks.
    const nova = MISSION_SETS[5]!.map((m) => m.goal);
    expect(nova).toContainEqual({ kind: 'combo', id: '3', count: 2 });
    expect(nova).toContainEqual({ kind: 'ramp', id: 'left-ramp', count: 3 });
  });
});
