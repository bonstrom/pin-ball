/** Keyboard and touch state turned into one step's `Controls`. */
import type { Zone } from './touch';
import type { Controls } from './world';

/** `isDown` includes a press latched since the last step; `isHeld` is only what is held now. */
export interface Latched<K> {
  isDown(key: K): boolean;
  isHeld(key: K): boolean;
}

/**
 * Flippers use the latched state, so a tap shorter than a frame still raises the flipper for one
 * step. The plunger and Space use the plain held state: a latched tap must not fire a weak
 * launch, and Space keeps its hold-to-aim behaviour.
 */
export function readControls(keys: Latched<string>, touch: Latched<Zone>, touchAiming: boolean, spacePressed: boolean): Controls {
  return {
    left: keys.isDown('ArrowLeft') || touch.isDown('left'),
    right: keys.isDown('ArrowRight') || touch.isDown('right'),
    down: keys.isHeld('ArrowDown') || touch.isHeld('plunger'),
    space: keys.isHeld('Space') || touchAiming,
    spacePressed,
  };
}
