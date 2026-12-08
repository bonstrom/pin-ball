/** The path from a touch to the flipper, as `src/main.ts` runs it each step. */
import { describe, expect, it } from 'vitest';
import { readControls } from './controls';
import { Input } from './input';
import { TOUCH } from './config';
import { TouchInput } from './touch';
import { World } from './world';

function setup() {
  const target = new EventTarget();
  const win = target as unknown as Window;
  const keys = new Input(win, () => undefined, () => undefined);
  const touch = new TouchInput(win, (x, y) => ({ x, y }), () => undefined);
  const world = new World();
  const pointer = (type: string, zoneX: number, zoneY: number, pointerId = 1) =>
    target.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { clientX: zoneX, clientY: zoneY, pointerId, pointerType: 'touch' }),
    );
  /** One frame with one step, as the loop runs it: read controls, step, clear the latch. */
  const frame = () => {
    world.step(readControls(keys, touch, false, false));
    keys.clearLatch();
    touch.clearLatch();
    return world.takeEvents();
  };
  return { world, pointer, frame, touch, keys, target };
}

describe('main loop input', () => {
  it('a 10 ms tap on the left zone between two frames raises the left flipper once', () => {
    const { world, pointer, frame } = setup();
    frame();
    const rest = world.left.angle;
    // Finger down and up again (10 ms) before the next frame runs.
    pointer('pointerdown', TOUCH.leftButtonX, TOUCH.buttonY);
    pointer('pointerup', TOUCH.leftButtonX, TOUCH.buttonY);
    const events = frame();
    // Up is anticlockwise for the left flipper: the angle gets smaller.
    expect(world.left.angle).toBeLessThan(rest - 0.1);
    expect(world.right.angle).toBe(world.right.rest);
    expect(events.filter((e) => e === 'paddle')).toHaveLength(1);
    // Only for that one step: the flipper falls back and no more paddle sounds.
    const raised = world.left.angle;
    const later = [frame(), frame(), frame()].flat();
    expect(later).not.toContain('paddle');
    expect(world.left.angle).toBeGreaterThan(raised);
  });

  it('a short tap on the plunger does not launch', () => {
    const { world, pointer, frame } = setup();
    frame();
    pointer('pointerdown', 562, 860);
    pointer('pointerup', 562, 860);
    frame();
    expect(world.plungerPower).toBe(0);
    expect(world.ballOnPlunger).toBe(true);
  });

  it('a quick key press raises the right flipper once', () => {
    const { world, frame, target } = setup();
    frame();
    const rest = world.right.angle;
    const key = (type: string) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code: 'ArrowRight' }));
    key('keydown');
    key('keyup');
    const events = frame();
    expect(world.right.angle).toBeGreaterThan(rest + 0.1);
    expect(events.filter((e) => e === 'paddle')).toHaveLength(1);
  });
});
