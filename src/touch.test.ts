import { describe, expect, it } from 'vitest';
import { BULLET, TABLE, TOUCH } from './config';
import { ENTRY_LAYOUT } from './initials';
import { ENTRY_ZONES, TouchInput, ZONES, zoneAt, type ZoneRule } from './touch';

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

  it('mutes from the icon in the top right of the HUD, before the pause zone', () => {
    // The `mute` slot of the HUD (x 564..586, y 2..22) is table y -68..-48.
    for (const [x, y] of [[564, -68], [575, -58], [586, -48], [596, -60]]) expect(zoneAt(x, y), `${x},${y}`).toBe('mute');
    expect(ZONES.findIndex((z) => z.zone === 'mute')).toBeLessThan(ZONES.findIndex((z) => z.zone === 'pause'));
    // The rest of the HUD still pauses, including the left of the slot and the lower half of the bar.
    expect(zoneAt(535, -58)).toBe('pause');
    expect(zoneAt(575, -20)).toBe('pause');
    expect(zoneAt(300, -58)).toBe('pause');
  });

  it('a tap on the mute icon is reported as a mute tap, also from a mouse', () => {
    const { touch, down } = touchScreen();
    down(575, -58)();
    expect(touch.takeTaps()).toEqual(['mute']);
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

describe('zone list', () => {
  /** `zoneAt` as it was written before the zone list (issue 0a), for comparison. */
  function oldZoneAt(x: number, y: number) {
    if (y < 0) return 'pause';
    if (Math.hypot(x - BULLET.spawnX, y - BULLET.spawnY) < TOUCH.shotRadius) return 'shot';
    if (x >= TABLE.laneWallX - 6 && y > TOUCH.plungerZoneY) return 'plunger';
    if (y > TOUCH.flipperZoneY) return x < TABLE.centerX ? 'left' : 'right';
    return 'none';
  }

  it('gives the same zone as before for a grid of points', () => {
    // Issue 1f added the `mute` zone in the top right of the HUD (tested above); without it nothing changed.
    const withoutMute = ZONES.filter((z) => z.zone !== 'mute');
    let points = 0;
    for (let x = -20; x <= TABLE.width + 20; x += 5) {
      for (let y = -TABLE.hudHeight; y <= TABLE.height + 120; y += 5) {
        expect(zoneAt(x, y, withoutMute), `${x},${y}`).toBe(oldZoneAt(x, y));
        points++;
      }
    }
    expect(points).toBeGreaterThan(20000);
  });

  it('checks zones in order, first match wins', () => {
    const corner: ZoneRule = { zone: 'shot', contains: (x, y) => y < 0 && x > 500 };
    expect(zoneAt(550, -30, [corner, ...ZONES])).toBe('shot');
    expect(zoneAt(100, -30, [corner, ...ZONES])).toBe('pause');
    expect(zoneAt(550, -30, [...ZONES, corner])).toBe('pause');
  });
});

describe('initials entry zones', () => {
  const L = ENTRY_LAYOUT;
  const withEntry = [...ENTRY_ZONES, ...ZONES];
  it('puts an up and a down arrow on each letter, and OK below', () => {
    for (const i of [0, 1, 2] as const) {
      expect(zoneAt(L.columnX(i), L.upY, withEntry)).toBe(`initialsUp${i}`);
      expect(zoneAt(L.columnX(i), L.downY, withEntry)).toBe(`initialsDown${i}`);
      expect(zoneAt(L.columnX(i) + L.columnHalfWidth - 1, L.upY - L.arrowHalfHeight + 1, withEntry)).toBe(`initialsUp${i}`);
    }
    expect(zoneAt(L.ok.x, L.ok.y, withEntry)).toBe('initialsOk');
    expect(zoneAt(L.ok.x, L.letterY, withEntry)).toBe('none');
  });
  it('keeps every entry zone clear of the flippers, the plunger, the shot and the HUD', () => {
    const entry = ENTRY_ZONES;
    const others = ZONES;
    expect(entry).toHaveLength(7);
    for (let x = 0; x <= TABLE.width; x += 5) {
      for (let y = -20; y <= 900; y += 5) {
        if (!entry.some((z) => z.contains(x, y))) continue;
        expect(zoneAt(x, y, others), `${x},${y}`).toBe('none');
      }
    }
  });
  it('reports a tap on an arrow like any other zone', () => {
    const { touch, down } = touchScreen();
    // Off by default: the same taps are no zone.
    down(L.ok.x, L.ok.y)();
    expect(touch.takeTaps()).toEqual(['none']);
    touch.entryZones = true;
    down(L.columnX(1), L.downY)();
    down(L.ok.x, L.ok.y)();
    expect(touch.takeTaps()).toEqual(['initialsDown1', 'initialsOk']);
  });
});
