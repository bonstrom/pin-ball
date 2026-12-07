import { describe, expect, it } from 'vitest';
import { BULLET, TABLE, TOUCH } from './config';
import { zoneAt } from './touch';

describe('touch zones', () => {
  it('puts each on-screen button in its own zone', () => {
    expect(zoneAt(TOUCH.leftButtonX, TOUCH.buttonY)).toBe('left');
    expect(zoneAt(TOUCH.rightButtonX, TOUCH.buttonY)).toBe('right');
    expect(zoneAt(BULLET.spawnX, BULLET.spawnY)).toBe('shot');
    expect(zoneAt(TABLE.laneCenterX, 860)).toBe('plunger');
  });

  it('keeps the buttons clear of the shot and plunger zones', () => {
    const r = TOUCH.buttonRadius;
    for (const [x, zone] of [
      [TOUCH.leftButtonX, 'left'],
      [TOUCH.rightButtonX, 'right'],
    ] as const) {
      for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]]) expect(zoneAt(x + dx, TOUCH.buttonY + dy)).toBe(zone);
    }
  });

  it('extends the flipper zones below the table, for thumbs on tall phones', () => {
    expect(zoneAt(40, TABLE.height + 80)).toBe('left');
    expect(zoneAt(450, TABLE.height + 80)).toBe('right');
  });

  it('pauses from the HUD and ignores the open playfield', () => {
    expect(zoneAt(300, -30)).toBe('pause');
    expect(zoneAt(TABLE.centerX, 400)).toBe('none');
  });
});
