import { describe, expect, it } from 'vitest';
import { applyDevSettings, DEV_SETTINGS } from './dev';
import { LEVELS, targetFor } from './levels';
import { World } from './world';

describe('dev settings', () => {
  it('applies the settings in the query string, in table order', () => {
    const world = new World();
    applyDevSettings(world, '?door=open&score=500&level=3&magic=full');
    // Level first, so the door opens on level 3 and the score is kept.
    expect(world.game.level).toBe(2);
    expect(world.game.score).toBe(500);
    expect(world.game.levelScore).toBe(targetFor(LEVELS[2]!, 'normal'));
    expect(world.doorPassable).toBe(true);
    expect(world.charge.value).toBe(world.charge.threshold);
  });

  it('shows the demo screens and ignores unknown or empty settings', () => {
    for (const [demo, status] of [['won', 'won'], ['over', 'gameOver'], ['paused', 'paused']] as const) {
      const world = new World();
      applyDevSettings(world, `?demo=${demo}&nonsense=1`);
      expect(world.game.status).toBe(status);
    }
    const world = new World();
    applyDevSettings(world, '?demo=transition&level=0');
    expect(world.game.level).toBe(0);
    expect(world.transition).toMatchObject({ toLevel: 1 });
  });

  it('?difficulty= plays on that difficulty; any setting reports that it applied (it skips the start card)', () => {
    const world = new World();
    expect(applyDevSettings(world, '?difficulty=hard')).toBe(true);
    expect(world.game.difficulty).toBe('hard');
    world.forceDoorOpen();
    expect(world.game.levelScore).toBe(18000);
    expect(applyDevSettings(new World(), '?nothing=1')).toBe(false);
    applyDevSettings(world, '?difficulty=bogus');
    expect(world.game.difficulty).toBe('normal');
  });

  it('takes a table, so an issue adds a setting as one entry', () => {
    const seen: string[] = [];
    applyDevSettings(new World(), '?ramp=1', { ...DEV_SETTINGS, ramp: (_, value) => seen.push(value) });
    expect(seen).toEqual(['1']);
  });
});
