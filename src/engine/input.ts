/**
 * Unified input across keyboard, mouse/touch and gamepad, distilled to the
 * single action this game needs: "jump/hold".
 *
 * Per physics tick the simulation consumes an {@link InputFrame}:
 *   - `hold`    : the action is currently held (used by ship/UFO/wave modes)
 *   - `pressed` : a fresh press edge occurred since the last sample (cube/ball)
 *
 * Recording `InputFrame`s per tick is exactly what ghost replays (M4) replay.
 */

export interface InputFrame {
  hold: boolean;
  pressed: boolean;
}

export const NO_INPUT: InputFrame = { hold: false, pressed: false };

export class InputManager {
  private held = false;
  private pressPending = false;
  private pointerCount = 0;
  private keyCount = 0;
  private gamepadWasDown = false;
  private attached = false;

  /** Optional element to bind pointer events to (defaults to window). */
  attach(target: HTMLElement | Window = window): void {
    if (this.attached) return;
    this.attached = true;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('pointerdown', this.onPointerDown as EventListener);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown as EventListener);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private static isActionKey(code: string): boolean {
    return (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'KeyW' ||
      code === 'KeyZ' ||
      code === 'Enter'
    );
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!InputManager.isActionKey(e.code)) return;
    if (e.repeat) return;
    e.preventDefault();
    this.keyCount++;
    this.setDown();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (!InputManager.isActionKey(e.code)) return;
    this.keyCount = Math.max(0, this.keyCount - 1);
    this.recomputeHeld();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerCount++;
    this.setDown();
    e.preventDefault?.();
  };

  private onPointerUp = (): void => {
    this.pointerCount = Math.max(0, this.pointerCount - 1);
    this.recomputeHeld();
  };

  private onBlur = (): void => {
    this.keyCount = 0;
    this.pointerCount = 0;
    this.recomputeHeld();
  };

  private setDown(): void {
    if (!this.held) this.pressPending = true;
    this.held = true;
  }

  private recomputeHeld(): void {
    this.held = this.keyCount > 0 || this.pointerCount > 0 || this.gamepadWasDown;
  }

  private pollGamepad(): void {
    const pads = navigator.getGamepads?.() ?? [];
    let down = false;
    for (const pad of pads) {
      if (!pad) continue;
      // Face-down button (A/Cross) or any shoulder as a jump.
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed || pad.buttons[5]?.pressed) {
        down = true;
        break;
      }
    }
    if (down && !this.gamepadWasDown) this.pressPending = true;
    this.gamepadWasDown = down;
    if (down) this.held = true;
    else this.recomputeHeld();
  }

  /** Sample the current input for one physics tick, consuming the press edge. */
  sample(): InputFrame {
    this.pollGamepad();
    const frame: InputFrame = { hold: this.held, pressed: this.pressPending };
    this.pressPending = false;
    return frame;
  }

  /** Peek without consuming (for UI). */
  get isHeld(): boolean {
    return this.held;
  }
}
