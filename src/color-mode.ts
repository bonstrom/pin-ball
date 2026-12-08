/**
 * Light and dark mode (issue 4a): which one is shown. Pure: no DOM and no storage of its own;
 * `src/main.ts` wires `ColorModeSetting` to `src/storage.ts` and the `prefers-color-scheme` query.
 *
 * The mode follows the device setting until the player picks one (`L` or the sun / moon icon);
 * the pick is saved and from then on wins over the device.
 */

export type ColorMode = 'light' | 'dark';

/** A stored or typed mode; anything else is null, which means "follow the device". */
export function parseColorMode(value: string | null | undefined): ColorMode | null {
  return value === 'light' || value === 'dark' ? value : null;
}

/** The mode to show: the saved choice, else the device's. */
export function resolveMode(saved: ColorMode | null, deviceIsDark: boolean): ColorMode {
  return saved ?? (deviceIsDark ? 'dark' : 'light');
}

export function toggle(mode: ColorMode): ColorMode {
  return mode === 'dark' ? 'light' : 'dark';
}

/** Where the choice is kept (`loadColorMode` / `saveColorMode` in `src/storage.ts`, or a stub in tests). */
export interface ColorModeStore {
  load(): ColorMode | null;
  save(mode: ColorMode): void;
}

/**
 * The mode in force. `forced` (the dev setting `?mode=`) is shown without being saved; the device
 * setting is followed only while nothing is saved or forced.
 */
export class ColorModeSetting {
  private saved: ColorMode | null;
  private deviceIsDark: boolean;

  constructor(
    private readonly store: ColorModeStore,
    deviceIsDark: boolean,
    forced: ColorMode | null = null,
  ) {
    this.saved = forced ?? store.load();
    this.deviceIsDark = deviceIsDark;
  }

  get mode(): ColorMode {
    return resolveMode(this.saved, this.deviceIsDark);
  }

  /** The device setting changed (the media query's `change` event). */
  deviceChanged(isDark: boolean): void {
    this.deviceIsDark = isDark;
  }

  /** The player switched (`L` or the icon): the other mode, saved. */
  toggle(): ColorMode {
    this.saved = toggle(this.mode);
    this.store.save(this.saved);
    return this.saved;
  }
}
