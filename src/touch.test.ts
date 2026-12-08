import { describe, expect, it } from 'vitest';
import { BULLET, TABLE, TOUCH } from './config';
import { ENTRY_LAYOUT } from './initials';
import { buttonX, CARD_LAYOUT, type CardView } from './card-layout';
import { CARD_ZONES, ENTRY_ZONES, PICK_ZONES, TAB_ZONES, TouchInput, ZONES, zoneAt, type ZoneRule } from './touch';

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
    // Issues 1f and 4a added the `mute` and `colorMode` zones in the top right of the HUD (tested
    // above); without them nothing changed.
    const withoutMute = ZONES.filter((z) => z.zone !== 'mute' && z.zone !== 'colorMode');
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

describe('difficulty picker and high-score tab zones (issue 2b)', () => {
  const C = CARD_LAYOUT;
  const list = (view: CardView) => [...CARD_ZONES[view], ...(view === 'entering' ? ENTRY_ZONES : []), ...ZONES];

  it('puts the three picker buttons on the start card, Easy to Hard, left to right', () => {
    PICK_ZONES.forEach((zone, i) => {
      expect(zoneAt(buttonX(i), C.title.pickY, list('title'))).toBe(zone);
      expect(zoneAt(buttonX(i) + C.pick.w / 2, C.title.pickY - C.pick.h / 2, list('title'))).toBe(zone);
    });
    // Between the rows and above them is the card: a tap there starts the game.
    expect(zoneAt(TABLE.centerX, C.title.pickY - 60, list('title'))).toBe('none');
  });

  it('puts the three tabs under OK while entering, and tabs and picker on the finished card', () => {
    TAB_ZONES.forEach((zone, i) => {
      expect(zoneAt(buttonX(i), C.entering.tabY, list('entering'))).toBe(zone);
      expect(zoneAt(buttonX(i), C.shown.tabY, list('shown'))).toBe(zone);
      expect(zoneAt(buttonX(i), C.shown.pickY, list('shown'))).toBe(PICK_ZONES[i]);
    });
    expect(CARD_ZONES.entering).toHaveLength(3);
    expect(CARD_ZONES.shown).toHaveLength(6);
  });

  it('keeps every card zone clear of the other zones active with it and of the flipper zone', () => {
    for (const view of ['title', 'entering', 'shown'] as const) {
      for (let x = 0; x <= TABLE.width; x += 4) {
        for (let y = -TABLE.hudHeight; y <= TABLE.height; y += 4) {
          if (!CARD_ZONES[view].some((z) => z.contains(x, y))) continue;
          // The entry's arrows and OK are zones only on the entering card.
          expect(zoneAt(x, y, view === 'entering' ? [...ENTRY_ZONES, ...ZONES] : ZONES), `${view} ${x},${y}`).toBe('none');
          expect(y).toBeLessThan(TOUCH.flipperZoneY);
        }
      }
    }
  });

  it('reports taps on the buttons only while a card is up, also from a mouse', () => {
    const { touch, down, target } = touchScreen();
    down(buttonX(2), C.title.pickY)();
    expect(touch.takeTaps()).toEqual(['none']);
    touch.card = 'title';
    down(buttonX(2), C.title.pickY)();
    expect(touch.takeTaps()).toEqual(['pickHard']);
    touch.card = 'entering';
    touch.entryZones = true;
    down(buttonX(0), C.entering.tabY)();
    down(ENTRY_LAYOUT.ok.x, ENTRY_LAYOUT.ok.y)();
    expect(touch.takeTaps()).toEqual(['tabEasy', 'initialsOk']);
    touch.card = 'shown';
    touch.entryZones = false;
    target.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), { clientX: buttonX(1), clientY: C.shown.tabY, pointerId: 99, pointerType: 'mouse' }));
    // A mouse click on the card itself counts while the card is up ("click to play again")...
    target.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), { clientX: 300, clientY: 400, pointerId: 98, pointerType: 'mouse' }));
    expect(touch.takeTaps()).toEqual(['tabNormal', 'none']);
    // ...and so do the initials arrows and OK.
    touch.card = 'entering';
    touch.entryZones = true;
    target.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), { clientX: ENTRY_LAYOUT.ok.x, clientY: ENTRY_LAYOUT.ok.y, pointerId: 97, pointerType: 'mouse' }));
    expect(touch.takeTaps()).toEqual(['initialsOk']);
    touch.card = null;
    touch.entryZones = false;
    down(buttonX(1), C.shown.pickY)();
    expect(touch.takeTaps()).toEqual(['none']);
    // With no card up, a mouse click on the table is still ignored.
    target.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), { clientX: 300, clientY: 400, pointerId: 96, pointerType: 'mouse' }));
    expect(touch.takeTaps()).toEqual([]);
  });
});

describe('the sun / moon icon (issue 4a)', () => {
  // The `mode` slot of the HUD (x 538..560, y 2..22) is table y -68..-48.
  it('switches from the icon, left of the mute icon, before the pause zone, on every card', () => {
    for (const [x, y] of [[538, -68], [549, -58], [560, -48], [540, -42]]) expect(zoneAt(x, y), `${x},${y}`).toBe('colorMode');
    const index = (zone: string) => ZONES.findIndex((z) => z.zone === zone);
    expect(index('colorMode')).toBeGreaterThan(index('mute'));
    expect(index('colorMode')).toBeLessThan(index('pause'));
    for (const view of ['title', 'entering', 'shown'] as const) {
      expect(zoneAt(549, -58, [...CARD_ZONES[view], ...ENTRY_ZONES, ...ZONES])).toBe('colorMode');
    }
    // The difficulty tag (x 476..532) and the lower half of the bar still pause.
    expect(zoneAt(530, -58)).toBe('pause');
    expect(zoneAt(549, -20)).toBe('pause');
  });

  it('does not overlap the mute zone', () => {
    const mute = ZONES.find((z) => z.zone === 'mute')!;
    const mode = ZONES.find((z) => z.zone === 'colorMode')!;
    for (let x = 500; x <= TABLE.width + 20; x += 0.5) {
      for (let y = -TABLE.hudHeight; y < 0; y += 1) expect(mute.contains(x, y) && mode.contains(x, y), `${x},${y}`).toBe(false);
    }
    // Every x stays below 562, where the mute zone starts.
    for (let y = -TABLE.hudHeight; y < 0; y += 2) expect(mode.contains(562, y)).toBe(false);
  });

  it('a tap on the icon is reported as a colorMode tap, also from a mouse', () => {
    const { touch, down, target } = touchScreen();
    down(549, -58)();
    target.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), { clientX: 549, clientY: -58, pointerId: 97, pointerType: 'mouse' }));
    expect(touch.takeTaps()).toEqual(['colorMode', 'colorMode']);
  });
});
