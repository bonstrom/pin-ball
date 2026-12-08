import { describe, expect, it } from 'vitest';
import { ColorModeSetting, parseColorMode, resolveMode, toggle, type ColorMode } from './color-mode';

describe('color mode', () => {
  it('parses light and dark; anything else follows the device', () => {
    expect(parseColorMode('light')).toBe('light');
    expect(parseColorMode('dark')).toBe('dark');
    for (const bad of [null, undefined, '', 'Dark', 'night', '1']) expect(parseColorMode(bad)).toBeNull();
  });

  it('resolves: a saved choice wins over the device', () => {
    expect(resolveMode(null, false)).toBe('light');
    expect(resolveMode(null, true)).toBe('dark');
    expect(resolveMode('light', true)).toBe('light');
    expect(resolveMode('dark', false)).toBe('dark');
  });

  it('toggles', () => {
    expect(toggle('light')).toBe('dark');
    expect(toggle('dark')).toBe('light');
  });
});

/** A stub storage that outlives the setting, like localStorage across a reload. */
function stubStore(initial: ColorMode | null = null) {
  const store = {
    value: initial as ColorMode | null,
    saves: 0,
    load: () => store.value,
    save: (mode: ColorMode) => {
      store.value = mode;
      store.saves++;
    },
  };
  return store;
}

describe('ColorModeSetting (stub storage)', () => {
  it('with nothing saved follows the device, also when the device setting changes', () => {
    const store = stubStore();
    const setting = new ColorModeSetting(store, false);
    expect(setting.mode).toBe('light');
    setting.deviceChanged(true);
    expect(setting.mode).toBe('dark');
    setting.deviceChanged(false);
    expect(setting.mode).toBe('light');
    expect(store.saves).toBe(0);
  });

  it('after L the choice is saved, survives a reload and no longer follows the device', () => {
    const store = stubStore();
    const setting = new ColorModeSetting(store, true);
    expect(setting.mode).toBe('dark');
    expect(setting.toggle()).toBe('light');
    expect(store.value).toBe('light');
    setting.deviceChanged(false);
    setting.deviceChanged(true);
    expect(setting.mode).toBe('light');

    const reloaded = new ColorModeSetting(store, true);
    expect(reloaded.mode).toBe('light');
    reloaded.deviceChanged(false);
    expect(reloaded.mode).toBe('light');
    expect(reloaded.toggle()).toBe('dark');
    expect(new ColorModeSetting(store, false).mode).toBe('dark');
  });

  it('a forced mode (?mode=) is shown but not saved', () => {
    const store = stubStore('light');
    const setting = new ColorModeSetting(store, false, 'dark');
    expect(setting.mode).toBe('dark');
    setting.deviceChanged(false);
    expect(setting.mode).toBe('dark');
    expect(store.value).toBe('light');
    expect(store.saves).toBe(0);
  });
});
