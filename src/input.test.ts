import { describe, expect, it } from 'vitest';
import { Input, SHORTCUT_KEYS } from './input';

/** An `Input` listening on a stand-in for `window`. */
function keyboard() {
  const target = new EventTarget();
  const input = new Input(target as unknown as Window, () => undefined, () => undefined);
  const key = (type: string, code: string, repeat = false) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));
  return { input, target, key };
}

describe('keyboard latch', () => {
  it('reports a press that is already over as down for exactly one step', () => {
    const { input, key } = keyboard();
    key('keydown', 'ArrowLeft');
    key('keyup', 'ArrowLeft');
    expect(input.isDown('ArrowLeft')).toBe(true);
    expect(input.isHeld('ArrowLeft')).toBe(false);
    input.clearLatch(); // the step used it
    expect(input.isDown('ArrowLeft')).toBe(false);
  });

  it('keeps a held key down across steps', () => {
    const { input, key } = keyboard();
    key('keydown', 'ArrowRight');
    for (let i = 0; i < 3; i++) {
      expect(input.isDown('ArrowRight')).toBe(true);
      expect(input.isHeld('ArrowRight')).toBe(true);
      input.clearLatch();
    }
    key('keyup', 'ArrowRight');
    expect(input.isDown('ArrowRight')).toBe(false);
  });

  it('forgets a latched press on blur', () => {
    const { input, key, target } = keyboard();
    key('keydown', 'ArrowLeft');
    key('keyup', 'ArrowLeft');
    target.dispatchEvent(new Event('blur'));
    expect(input.isDown('ArrowLeft')).toBe(false);
  });

  it('ignores keys that are not game keys', () => {
    const { input, key } = keyboard();
    key('keydown', 'KeyX');
    expect(input.isDown('KeyX')).toBe(false);
  });
});

describe('text entry', () => {
  it('is off by default: P is a shortcut and other letters are ignored', () => {
    const { input, key } = keyboard();
    expect(input.textEntry).toBe(false);
    key('keydown', 'KeyP');
    key('keydown', 'KeyA');
    expect(input.takePress('KeyP')).toBe(true);
    expect(input.takeTyped()).toEqual([]);
  });

  it('swallows shortcut letters: they only type', () => {
    const { input, key } = keyboard();
    input.textEntry = true;
    for (const code of ['KeyP', 'KeyM', 'KeyL', 'KeyQ', 'KeyE', 'KeyA']) {
      key('keydown', code);
      key('keyup', code);
    }
    key('keydown', 'KeyB', true); // auto-repeat does not type again
    for (const code of SHORTCUT_KEYS) {
      expect(input.takePress(code), code).toBe(false);
      expect(input.isDown(code), code).toBe(false);
    }
    expect(input.takeTyped()).toEqual(['P', 'M', 'L', 'Q', 'E', 'A']);
    expect(input.takeTyped()).toEqual([]);
  });

  it('keeps arrows and Enter working; switching drops pending shortcut presses and letters', () => {
    const { input, key } = keyboard();
    key('keydown', 'KeyP');
    input.textEntry = true;
    expect(input.takePress('KeyP')).toBe(false);
    key('keydown', 'ArrowUp');
    key('keydown', 'Enter');
    expect(input.takePress('ArrowUp')).toBe(true);
    expect(input.takePress('Enter')).toBe(true);
    key('keydown', 'KeyZ');
    input.textEntry = false;
    expect(input.takeTyped()).toEqual([]);
    key('keydown', 'KeyP');
    expect(input.takePress('KeyP')).toBe(true);
  });

  it('M (mute) is a shortcut, and does nothing while initials are typed', () => {
    const { input, key } = keyboard();
    expect(SHORTCUT_KEYS).toContain('KeyM');
    key('keydown', 'KeyM');
    expect(input.takePress('KeyM')).toBe(true);
    input.textEntry = true;
    key('keydown', 'KeyM');
    expect(input.takePress('KeyM')).toBe(false);
    expect(input.takeTyped()).toEqual(['M']);
  });

  it('L (light / dark) is a shortcut, and does nothing while initials are typed', () => {
    const { input, key } = keyboard();
    expect(SHORTCUT_KEYS).toContain('KeyL');
    key('keydown', 'KeyL');
    expect(input.takePress('KeyL')).toBe(true);
    input.textEntry = true;
    key('keydown', 'KeyL');
    expect(input.takePress('KeyL')).toBe(false);
    expect(input.takeTyped()).toEqual(['L']);
  });

  it('a new shortcut key is one entry in the list', () => {
    const { input, key } = keyboard();
    SHORTCUT_KEYS.push('KeyM');
    try {
      key('keydown', 'KeyM');
      expect(input.takePress('KeyM')).toBe(true);
      input.textEntry = true;
      key('keydown', 'KeyM');
      expect(input.takePress('KeyM')).toBe(false);
      expect(input.takeTyped()).toEqual(['M']);
    } finally {
      SHORTCUT_KEYS.pop();
    }
  });

  it('issue 2b: Q, E, 1, 2, 3, Tab and Shift+Tab are shortcuts; Q and E only type while initials are entered', () => {
    const { input, target, key } = keyboard();
    const tab = (shiftKey: boolean) => target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab', repeat: false, shiftKey }));
    for (const code of ['KeyQ', 'KeyE', 'Digit1', 'Digit2', 'Digit3']) {
      key('keydown', code);
      expect(input.takePress(code), code).toBe(true);
    }
    tab(false);
    tab(true);
    expect(input.takePress('Tab')).toBe(true);
    expect(input.takePress('ShiftTab')).toBe(true);
    input.textEntry = true;
    key('keydown', 'KeyQ');
    key('keydown', 'KeyE');
    expect(input.takePress('KeyQ')).toBe(false);
    expect(input.takePress('KeyE')).toBe(false);
    expect(input.takeTyped()).toEqual(['Q', 'E']);
    // A Tab or digit pressed while typing is dropped when the entry ends, so it never acts later.
    tab(false);
    key('keydown', 'Digit2');
    input.textEntry = false;
    expect(input.takePress('Tab')).toBe(false);
    expect(input.takePress('Digit2')).toBe(false);
  });

  it('keeps Tab from moving the focus off the game', () => {
    const { target } = keyboard();
    const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab', repeat: false });
    target.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });
});
