/**
 * Letter keys that work a shortcut (`P` pause). A later issue adds its key as one entry
 * (`'KeyM'` mute, `'KeyL'` light / dark, `'KeyQ'` / `'KeyE'` tabs). While `Input.textEntry` is on
 * they only type and never fire.
 */
export const SHORTCUT_KEYS: string[] = [
  'KeyP',
  'KeyM',
  'KeyQ',
  'KeyE',
  'Digit1',
  'Digit2',
  'Digit3',
  'Tab',
  'ShiftTab',
  'KeyL',
];

const PLAY_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space', 'Enter', 'Backspace'];
const isGameKey = (code: string) => PLAY_KEYS.includes(code) || SHORTCUT_KEYS.includes(code);
const isLetter = (code: string) => /^Key[A-Z]$/.test(code);
/** Shift+Tab is reported as its own code, `ShiftTab` (issue 2b: tabs backwards). */
const codeOf = (e: KeyboardEvent) => (e.code === 'Tab' && e.shiftKey ? 'ShiftTab' : e.code);

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  /** Keys that went down since the last physics step, so a press shorter than a frame still counts. */
  private latched = new Set<string>();
  /** Letters typed while `textEntry` is on, oldest first. */
  private typed: string[] = [];
  private entering = false;

  constructor(target: Window, onFirstKey: () => void, onBlur: () => void) {
    target.addEventListener('keydown', (e) => {
      onFirstKey();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.entering && isLetter(e.code)) {
        e.preventDefault();
        if (!e.repeat) this.typed.push(e.code.slice(3));
        return;
      }
      const code = codeOf(e);
      if (!isGameKey(code)) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.add(code);
      this.held.add(code);
      this.latched.add(code);
    });
    target.addEventListener('keyup', (e) => {
      if (!isGameKey(e.code)) return;
      e.preventDefault();
      this.held.delete(e.code);
      if (e.code === 'Tab') this.held.delete('ShiftTab');
    });
    // Key-up events are lost when the window loses focus.
    target.addEventListener('blur', () => {
      this.held.clear();
      this.pressed.clear();
      this.latched.clear();
      this.typed.length = 0;
      onBlur();
    });
  }

  /**
   * Text entry (initials): while on, letter keys are reported only by `takeTyped` and never as
   * shortcut presses. Arrows, Space and Enter work as usual. Off by default. Switching it either
   * way drops shortcut presses and letters not taken yet.
   */
  get textEntry(): boolean {
    return this.entering;
  }

  set textEntry(on: boolean) {
    if (on === this.entering) return;
    this.entering = on;
    this.typed.length = 0;
    for (const code of SHORTCUT_KEYS) {
      this.pressed.delete(code);
      this.held.delete(code);
      this.latched.delete(code);
    }
  }

  /** Held now, or pressed since the last `clearLatch()` (a short tap counts for one step). */
  isDown(code: string): boolean {
    return this.held.has(code) || this.latched.has(code);
  }

  /** Held right now; a tap that is already over does not count. */
  isHeld(code: string): boolean {
    return this.held.has(code);
  }

  /** Call after each physics step. */
  clearLatch(): void {
    this.latched.clear();
  }

  /** True once per key press. */
  takePress(code: string): boolean {
    return this.pressed.delete(code);
  }

  /** The letters typed (A–Z) since the last call, while `textEntry` is on. */
  takeTyped(): string[] {
    return this.typed.splice(0);
  }
}
