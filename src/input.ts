const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space', 'KeyP', 'Enter']);

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  /** Keys that went down since the last physics step, so a press shorter than a frame still counts. */
  private latched = new Set<string>();

  constructor(target: Window, onFirstKey: () => void, onBlur: () => void) {
    target.addEventListener('keydown', (e) => {
      onFirstKey();
      if (!GAME_KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
      this.latched.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      if (!GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      this.held.delete(e.code);
    });
    // Key-up events are lost when the window loses focus.
    target.addEventListener('blur', () => {
      this.held.clear();
      this.pressed.clear();
      this.latched.clear();
      onBlur();
    });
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
}
