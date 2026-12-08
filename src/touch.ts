/** Touch controls: screen zones for the flippers, plunger, magic shot and pause. */
import { CARD_LAYOUT, inButton, type CardView } from './card-layout';
import { BULLET, TABLE, TOUCH } from './config';
import { ENTRY_LAYOUT } from './initials';

export type Zone =
  | 'left'
  | 'right'
  | 'plunger'
  | 'shot'
  | 'pause'
  | `initials${'Up' | 'Down'}${0 | 1 | 2}`
  | 'initialsOk'
  | 'mute'
  | `pick${'Easy' | 'Normal' | 'Hard'}`
  | `tab${'Easy' | 'Normal' | 'Hard'}`
  | 'colorMode'
  | 'none';

/** A screen zone: the control it works and whether a table point (x, y) is inside it. */
export interface ZoneRule {
  zone: Zone;
  contains(x: number, y: number): boolean;
}

/**
 * The initials card's zones: they lie in the middle of the table, clear of every other zone.
 */
function entryZones(): ZoneRule[] {
  const L = ENTRY_LAYOUT;
  const rules: ZoneRule[] = [];
  for (const i of [0, 1, 2] as const) {
    const near = (x: number) => Math.abs(x - L.columnX(i)) <= L.columnHalfWidth;
    rules.push({ zone: `initialsUp${i}`, contains: (x, y) => near(x) && Math.abs(y - L.upY) <= L.arrowHalfHeight });
    rules.push({ zone: `initialsDown${i}`, contains: (x, y) => near(x) && Math.abs(y - L.downY) <= L.arrowHalfHeight });
  }
  const { ok } = L;
  rules.push({ zone: 'initialsOk', contains: (x, y) => Math.abs(x - ok.x) <= ok.w / 2 && Math.abs(y - ok.y) <= ok.h / 2 });
  return rules;
}

/**
 * The zones, checked in order; the first match wins and a touch matching none is `'none'`. A
 * later issue adds a zone as one entry (e.g. `mute` before `pause`, so the icon in the HUD wins).
 */
export const ZONES: ZoneRule[] = [
  // The mute icon, top right of the HUD (slot `mute`, x 564..586); right of the sun / moon slot.
  { zone: 'mute', contains: (x, y) => x >= 562 && y < -TABLE.hudHeight + 30 },
  // The sun / moon icon (slot `mode`, x 538..560), left of the mute icon (issue 4a).
  { zone: 'colorMode', contains: (x, y) => x >= 536 && x < 562 && y < -TABLE.hudHeight + 30 },
  { zone: 'pause', contains: (_, y) => y < 0 },
  { zone: 'shot', contains: (x, y) => Math.hypot(x - BULLET.spawnX, y - BULLET.spawnY) < TOUCH.shotRadius },
  { zone: 'plunger', contains: (x, y) => x >= TABLE.laneWallX - 6 && y > TOUCH.plungerZoneY },
  { zone: 'left', contains: (x, y) => y > TOUCH.flipperZoneY && x < TABLE.centerX },
  { zone: 'right', contains: (_, y) => y > TOUCH.flipperZoneY },
];

/** The initials card's zones, checked before `ZONES` while the card is up (`TouchInput.entryZones`). */
export const ENTRY_ZONES: ZoneRule[] = entryZones();
const WITH_ENTRY: ZoneRule[] = [...ENTRY_ZONES, ...ZONES];

/** Issue 2b: the difficulty picker's three buttons and the high-score tabs, Easy first. */
export const PICK_ZONES = ['pickEasy', 'pickNormal', 'pickHard'] as const;
export const TAB_ZONES = ['tabEasy', 'tabNormal', 'tabHard'] as const;

function rowZones(zones: readonly Zone[], y: number, size: { w: number; h: number }): ZoneRule[] {
  return zones.map((zone, i) => ({ zone, contains: (x: number, ty: number) => inButton(x, ty, i, y, size) }));
}

/**
 * The start and end cards' buttons (issue 2b), checked before everything else while that card is
 * up (`TouchInput.card`): the picker on the start card; the tabs during the initials entry; tabs
 * and picker once the entry is done. They lie in the middle of the table, clear of every other zone.
 */
export const CARD_ZONES: Record<CardView, ZoneRule[]> = {
  title: rowZones(PICK_ZONES, CARD_LAYOUT.title.pickY, CARD_LAYOUT.pick),
  entering: rowZones(TAB_ZONES, CARD_LAYOUT.entering.tabY, CARD_LAYOUT.tab),
  shown: [...rowZones(TAB_ZONES, CARD_LAYOUT.shown.tabY, CARD_LAYOUT.tab), ...rowZones(PICK_ZONES, CARD_LAYOUT.shown.pickY, CARD_LAYOUT.pick)],
};
const WITH_CARD: Record<CardView, ZoneRule[]> = {
  title: [...CARD_ZONES.title, ...ZONES],
  entering: [...CARD_ZONES.entering, ...WITH_ENTRY],
  shown: [...CARD_ZONES.shown, ...ZONES],
};
const isCardZone = (zone: Zone) => zone.startsWith('pick') || zone.startsWith('tab');

/** Which control a touch at table point (x, y) works. y < 0 is the HUD; y > height is below the table. */
export function zoneAt(x: number, y: number, zones: readonly ZoneRule[] = ZONES): Zone {
  for (const rule of zones) if (rule.contains(x, y)) return rule.zone;
  return 'none';
}

/** What the renderer needs to draw the touch controls. */
export interface TouchView {
  /** A touch screen is in use: draw the on-screen buttons and touch hints. */
  readonly enabled: boolean;
  isDown(zone: Zone): boolean;
}

export class TouchInput implements TouchView {
  enabled: boolean;
  /** Pointer id -> the zone it went down in. A finger keeps its zone until lifted. */
  private pointers = new Map<number, Zone>();
  private taps: Zone[] = [];
  /** Zones touched since the last physics step, so a tap shorter than a frame still counts. */
  private latched = new Set<Zone>();
  /** The initials card is up: its arrows and OK are zones too (see `ENTRY_ZONES`). */
  entryZones = false;
  /** A start or end card with buttons is up (issue 2b): its buttons are zones too (see `CARD_ZONES`). */
  card: CardView | null = null;

  constructor(
    target: Window,
    /** Client (CSS pixel) coordinates to table coordinates. */
    toTable: (clientX: number, clientY: number) => { x: number; y: number },
    onFirstTouch: () => void,
  ) {
    this.enabled = target.matchMedia?.('(pointer: coarse)').matches ?? false;
    target.addEventListener(
      'pointerdown',
      (e) => {
        const { x, y } = toTable(e.clientX, e.clientY);
        const zone = this.card ? zoneAt(x, y, WITH_CARD[this.card]) : this.entryZones ? zoneAt(x, y, WITH_ENTRY) : zoneAt(x, y);
        // Desktop keeps the keyboard for play; a mouse can click the magic shot, the mute and sun / moon icons,
        // and, while a card is up, everything on it: its buttons, the initials arrows and OK, and
        // the card itself ("click to start", "click to play again").
        const onCard = this.card !== null && (isCardZone(zone) || zone.startsWith('initials') || zone === 'none');
        if (e.pointerType === 'mouse' && zone !== 'shot' && zone !== 'mute' && zone !== 'colorMode' && !onCard) return;
        if (e.pointerType !== 'mouse') this.enabled = true;
        e.preventDefault();
        onFirstTouch();
        this.pointers.set(e.pointerId, zone);
        this.latched.add(zone);
        this.taps.push(zone);
      },
      { passive: false },
    );
    const lift = (e: PointerEvent) => this.pointers.delete(e.pointerId);
    target.addEventListener('pointerup', lift);
    target.addEventListener('pointercancel', lift);
    target.addEventListener('blur', () => {
      this.pointers.clear();
      this.latched.clear();
      this.taps.length = 0;
    });
    // Long presses would otherwise open the context menu or select text.
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** A finger is on the zone, or touched it since the last `clearLatch()` (a short tap counts for one step). */
  isDown(zone: Zone): boolean {
    return this.latched.has(zone) || this.isHeld(zone);
  }

  /** A finger is on the zone right now; a tap that is already over does not count. */
  isHeld(zone: Zone): boolean {
    for (const z of this.pointers.values()) if (z === zone) return true;
    return false;
  }

  /** Call after each physics step. */
  clearLatch(): void {
    this.latched.clear();
  }

  /** The zones touched since the last call, in order. */
  takeTaps(): Zone[] {
    return this.taps.splice(0);
  }
}
