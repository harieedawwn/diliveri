import type { PlayerInputFrame } from './types';

/**
 * Unified input collector for keyboard, mouse orbit drag, and mobile touch controls.
 * Produces zero allocations per frame via a single reused frame object.
 */
class InputManager {
  private keys = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;

  // Touch state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchJumpHeld = false;

  // Camera orbit deltas accumulated from pointer drag
  private orbitDeltaX = 0;
  private orbitDeltaY = 0;

  private frame: PlayerInputFrame = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpHeld: false,
    jumpPressed: false,
    interactPressed: false,
    orbitDeltaX: 0,
    orbitDeltaY: 0,
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
      }
    }

    if (!this.keys.has(code)) {
      if (code === 'Space') this.jumpQueued = true;
      if (code === 'KeyE') this.interactQueued = true;
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onClearAll = () => {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchJumpHeld = false;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.orbitDeltaX = 0;
    this.orbitDeltaY = 0;
  };

  private onVisibilityChange = () => {
    if (document.hidden) this.onClearAll();
  };

  attach(): () => void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onClearAll);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onClearAll);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    };
  }

  clearHeld(): void {
    this.onClearAll();
  }

  setTouchMove(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  setTouchSprint(active: boolean): void {
    this.touchSprint = active;
  }

  setTouchJump(active: boolean): void {
    if (active && !this.touchJumpHeld) {
      this.jumpQueued = true;
    }
    this.touchJumpHeld = active;
  }

  triggerInteract(): void {
    this.interactQueued = true;
  }

  isInteractHeld(): boolean {
    return this.keys.has('KeyE');
  }

  isDescendHeld(): boolean {
    return (
      this.keys.has('KeyC') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight')
    );
  }

  addOrbitDelta(dx: number, dy: number): void {
    this.orbitDeltaX += dx;
    this.orbitDeltaY += dy;
  }

  consumeFrame(): PlayerInputFrame {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;

    let mx = kx + this.touchMoveX;
    let my = ky + this.touchMoveY;
    const lenSq = mx * mx + my * my;
    if (lenSq > 1) {
      const inv = 1 / Math.sqrt(lenSq);
      mx *= inv;
      my *= inv;
    }

    this.frame.moveX = mx;
    this.frame.moveY = my;
    this.frame.sprint =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    this.frame.jumpHeld = this.keys.has('Space') || this.touchJumpHeld;
    this.frame.jumpPressed = this.jumpQueued;
    this.frame.interactPressed = this.interactQueued;
    this.frame.orbitDeltaX = this.orbitDeltaX;
    this.frame.orbitDeltaY = this.orbitDeltaY;

    this.jumpQueued = false;
    this.interactQueued = false;
    this.orbitDeltaX = 0;
    this.orbitDeltaY = 0;

    return this.frame;
  }
}

export const inputManager = new InputManager();
