import { describe, expect, it } from 'vitest';
import { Input } from './input';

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
