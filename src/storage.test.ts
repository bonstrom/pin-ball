import { afterEach, describe, expect, it } from 'vitest';
import { KEYS, load, loadColorMode, loadHighScore, save, saveColorMode, saveHighScore } from './storage';

const g = globalThis as Record<string, unknown>;

afterEach(() => {
  delete g.localStorage;
});

describe('storage', () => {
  it('loads and saves strings, and the high score under its old key', () => {
    const store = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    expect(load('x')).toBeNull();
    save('x', 'hello');
    expect(load('x')).toBe('hello');
    expect(loadHighScore()).toBe(0);
    saveHighScore(1234);
    expect(store.get(KEYS.highScore)).toBe('1234');
    expect(KEYS.highScore).toBe('pinball.highScore');
    expect(loadHighScore()).toBe(1234);
  });

  it('works without storage', () => {
    g.localStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(load('x')).toBeNull();
    expect(() => save('x', '1')).not.toThrow();
    expect(loadHighScore()).toBe(0);
    delete g.localStorage;
    expect(load('x')).toBeNull();
  });

  it('keeps the colour mode under pinball.colorMode; missing or bad values mean follow the device (issue 4a)', () => {
    const store = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    expect(loadColorMode()).toBeNull();
    saveColorMode('dark');
    expect(store.get('pinball.colorMode')).toBe('dark');
    expect(loadColorMode()).toBe('dark');
    saveColorMode('light');
    expect(loadColorMode()).toBe('light');
    store.set(KEYS.colorMode, 'purple');
    expect(loadColorMode()).toBeNull();
    delete g.localStorage;
    expect(loadColorMode()).toBeNull();
  });
});
