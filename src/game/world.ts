/**
 * A play session for a single level: owns the sim state, colliders, input and
 * per-tick stepping, and translates simulation events into game flow (death →
 * instant restart, reaching the end → win). Rendering reads interpolated
 * positions from here.
 */

import type { InputManager } from '../engine/input';
import { buildColliders, type LevelColliders } from './collision';
import type { LevelData } from './level';
import { createSimState, type SimState } from './state';
import { stepSim, type StepEvents } from './simulation';

export interface WorldEvents {
  onDeath?: (state: SimState) => void;
  onWin?: (state: SimState) => void;
  onJump?: () => void;
  onLand?: () => void;
}

export class World {
  readonly level: LevelData;
  readonly colliders: LevelColliders;
  state: SimState;
  attempts = 1;
  private input: InputManager;
  private events: WorldEvents;

  // Interpolation snapshot (position before the most recent tick).
  private prevX = 0;
  private prevY = 0;
  private prevRot = 0;
  private snap = false;

  constructor(level: LevelData, input: InputManager, events: WorldEvents = {}) {
    this.level = level;
    this.colliders = buildColliders(level);
    this.input = input;
    this.events = events;
    this.state = createSimState(level);
    this.syncPrev();
  }

  private syncPrev(): void {
    this.prevX = this.state.player.x;
    this.prevY = this.state.player.y;
    this.prevRot = this.state.player.rotation;
  }

  reset(): void {
    this.state = createSimState(this.level);
    this.syncPrev();
    this.snap = true;
  }

  /** Advance one fixed tick. */
  update(dt: number): void {
    const p = this.state.player;
    this.prevX = p.x;
    this.prevY = p.y;
    this.prevRot = p.rotation;

    const frame = this.input.sample();
    const ev: StepEvents = stepSim(this.state, this.colliders, frame, dt);
    this.handleEvents(ev);
  }

  private handleEvents(ev: StepEvents): void {
    if (ev.jumped) this.events.onJump?.();
    if (ev.landed) this.events.onLand?.();
    if (ev.won) {
      this.events.onWin?.(this.state);
      return;
    }
    if (ev.died) {
      this.events.onDeath?.(this.state);
      this.attempts++;
      this.reset();
    }
  }

  /** Interpolated player position for smooth rendering. */
  interpolated(alpha: number): { x: number; y: number; rotation: number } {
    if (this.snap) {
      this.snap = false;
      return {
        x: this.state.player.x,
        y: this.state.player.y,
        rotation: this.state.player.rotation,
      };
    }
    const p = this.state.player;
    const t = alpha;
    return {
      x: this.prevX + (p.x - this.prevX) * t,
      y: this.prevY + (p.y - this.prevY) * t,
      rotation: this.prevRot + (p.rotation - this.prevRot) * t,
    };
  }

  get progress(): number {
    return Math.max(0, Math.min(1, this.state.player.x / this.state.finishX));
  }

  get finished(): boolean {
    return this.state.player.won;
  }
}
