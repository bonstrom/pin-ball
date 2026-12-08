/** Touch controls: screen zones for the flippers, plunger, magic shot and pause. */
import { BULLET, TABLE, TOUCH } from './config';

export type Zone =
  | 'left'
  | 'right'
  | 'plunger'
  | 'shot'
  | 'pause'
  | 'mute'
  | 'none';

/** A screen zone: the control it works and whether a table point (x, y) is inside it. */
export interface ZoneRule {
  zone: Zone;
  contains(x: number, y: number): boolean;
}

/**
 * The zones, checked in order; the first match wins and a touch matching none is `'none'`. A
 * later issue adds a zone as one entry (e.g. `mute` before `pause`, so the icon in the HUD wins).
 */
export const ZONES: ZoneRule[] = [
  // The mute icon, top right of the HUD (slot `mute`, x 564..586); right of the sun / moon slot.
  { zone: 'mute', contains: (x, y) => x >= 562 && y < -TABLE.hudHeight + 30 },
  { zone: 'pause', contains: (_, y) => y < 0 },
  { zone: 'shot', contains: (x, y) => Math.hypot(x - BULLET.spawnX, y - BULLET.spawnY) < TOUCH.shotRadius },
  { zone: 'plunger', contains: (x, y) => x >= TABLE.laneWallX - 6 && y > TOUCH.plungerZoneY },
  { zone: 'left', contains: (x, y) => y > TOUCH.flipperZoneY && x < TABLE.centerX },
  { zone: 'right', contains: (_, y) => y > TOUCH.flipperZoneY },
];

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
        const zone = zoneAt(x, y);
        // Desktop keeps the keyboard; a mouse can only click the magic shot and the mute icon.
        if (e.pointerType === 'mouse' && zone !== 'shot' && zone !== 'mute') return;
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
