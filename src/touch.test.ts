import { describe, expect, it } from 'vitest';
import { BULLET, TABLE, TOUCH } from './config';
import { TouchInput, zoneAt } from './touch';

/** A stand-in for `window` that the touch handler can listen on. */
function touchScreen() {
  const target = new EventTarget();
  // Client coordinates are table coordinates here.
  const touch = new TouchInput(target as unknown as Window, (x, y) => ({ x, y }), () => undefined);
  let next = 1;
  const pointer = (type: string, x: number, y: number, pointerId: number) =>
    target.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { clientX: x, clientY: y, pointerId, pointerType: 'touch' }),
    );
  return {
    touch,
    target,
    /** Puts a finger on (x, y); returns a function that lifts it. */
    down(x: number, y: number) {
      const id = next++;
      pointer('pointerdown', x, y, id);
      return () => pointer('pointerup', x, y, id);
    },
  };
}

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

describe('touch latch', () => {
  const left = { x: TOUCH.leftButtonX, y: TOUCH.buttonY };

  it('reports a tap that is already over as down for exactly one step', () => {
    const { touch, down } = touchScreen();
    down(left.x, left.y)();
    expect(touch.isDown('left')).toBe(true);
    expect(touch.isHeld('left')).toBe(false);
    expect(touch.isDown('right')).toBe(false);
    touch.clearLatch(); // the step used it
    expect(touch.isDown('left')).toBe(false);
  });

  it('keeps a held finger down across steps', () => {
    const { touch, down } = touchScreen();
    const lift = down(left.x, left.y);
    for (let i = 0; i < 3; i++) {
      expect(touch.isDown('left')).toBe(true);
      expect(touch.isHeld('left')).toBe(true);
      touch.clearLatch();
    }
    lift();
    expect(touch.isDown('left')).toBe(false);
  });

  it('forgets a latched tap on blur', () => {
    const { touch, down, target } = touchScreen();
    down(left.x, left.y)();
    target.dispatchEvent(new Event('blur'));
    expect(touch.isDown('left')).toBe(false);
  });
});
