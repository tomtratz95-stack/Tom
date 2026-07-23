/**
 * A play session for a single level: owns the sim state, colliders, input and
 * per-tick stepping, and translates simulation events into game flow (death →
 * instant restart, reaching the end → win). In Practice mode, death respawns
 * at the last placed checkpoint instead of the start.
 */

import { encodeFrame, ReplayGhost, type Replay } from './replay';
import type { InputManager } from '../engine/input';
import { buildColliders, type LevelColliders } from './collision';
import type { LevelData } from './level';
import { cloneSimState, createSimState, type SimState } from './state';
import { stepSim, type StepEvents } from './simulation';

export interface WorldEvents {
  onDeath?: (state: SimState) => void;
  onWin?: (state: SimState) => void;
  onJump?: () => void;
  onLand?: () => void;
  onTrigger?: (ev: StepEvents) => void;
  /** Called after a (re)spawn with the sim time to resync audio from. */
  onRespawn?: (fromTime: number) => void;
}

export interface WorldOptions {
  /** Best prior run to display as a ghost. */
  ghostReplay?: Replay;
}

export class World {
  readonly level: LevelData;
  readonly colliders: LevelColliders;
  state: SimState;
  attempts = 1;
  practice = false;
  ghost: ReplayGhost | null = null;
  private checkpoints: SimState[] = [];
  private input: InputManager;
  private events: WorldEvents;
  private recorder: number[] = [];
  private suggestedXs: number[] = [];
  private suggestPtr = 0;

  // Interpolation snapshot (position before the most recent tick).
  private prevX = 0;
  private prevY = 0;
  private prevRot = 0;
  private snap = false;

  constructor(level: LevelData, input: InputManager, events: WorldEvents = {}, options: WorldOptions = {}) {
    this.level = level;
    this.colliders = buildColliders(level);
    this.input = input;
    this.events = events;
    this.state = createSimState(level);
    if (options.ghostReplay) this.ghost = new ReplayGhost(level, options.ghostReplay);
    this.syncPrev();
  }

  /** Adaptive practice: auto-drop checkpoints just before these X positions. */
  setSuggestedCheckpoints(xs: number[]): void {
    this.suggestedXs = [...xs].sort((a, b) => a - b);
    this.suggestPtr = 0;
  }

  /** The completed run's inputs, for saving as a ghost replay. */
  getReplay(): Replay {
    return {
      version: 1,
      ticks: this.recorder.length,
      won: this.state.player.won,
      finalX: this.state.player.x,
      codes: [...this.recorder],
    };
  }

  private syncPrev(): void {
    this.prevX = this.state.player.x;
    this.prevY = this.state.player.y;
    this.prevRot = this.state.player.rotation;
  }

  /** Restart from the beginning (clears checkpoints). */
  restart(): void {
    this.checkpoints = [];
    this.state = createSimState(this.level);
    this.recorder = [];
    this.suggestPtr = 0;
    this.ghost?.reset();
    this.syncPrev();
    this.snap = true;
    this.events.onRespawn?.(0);
  }

  private respawn(): void {
    const cp = this.practice && this.checkpoints.length > 0 ? this.checkpoints[this.checkpoints.length - 1] : null;
    this.state = cp ? cloneSimState(cp) : createSimState(this.level);
    this.recorder = [];
    if (!cp) {
      this.suggestPtr = 0;
      this.ghost?.reset();
    }
    this.syncPrev();
    this.snap = true;
    this.events.onRespawn?.(this.state.time);
  }

  /** Practice: drop a checkpoint at the current state. */
  placeCheckpoint(): void {
    if (this.state.player.alive) this.checkpoints.push(cloneSimState(this.state));
  }

  /** Practice: remove the most recent checkpoint. */
  popCheckpoint(): void {
    this.checkpoints.pop();
  }

  get checkpointCount(): number {
    return this.checkpoints.length;
  }

  setPractice(on: boolean): void {
    this.practice = on;
    if (!on) this.checkpoints = [];
  }

  /** Advance one fixed tick. */
  update(dt: number): void {
    const p = this.state.player;
    this.prevX = p.x;
    this.prevY = p.y;
    this.prevRot = p.rotation;

    const frame = this.input.sample();
    this.recorder.push(encodeFrame(frame));
    const ev: StepEvents = stepSim(this.state, this.colliders, frame, dt);

    // Ghost of the best run advances on the same clock.
    this.ghost?.step(dt);

    // Adaptive practice: auto-checkpoint just before hotspots.
    if (this.practice && this.state.player.alive) {
      while (this.suggestPtr < this.suggestedXs.length && this.state.player.x >= this.suggestedXs[this.suggestPtr]) {
        this.placeCheckpoint();
        this.suggestPtr++;
      }
    }

    this.handleEvents(ev);
  }

  private handleEvents(ev: StepEvents): void {
    if (ev.jumped) this.events.onJump?.();
    if (ev.landed) this.events.onLand?.();
    if (ev.pad || ev.orb || ev.portal) this.events.onTrigger?.(ev);
    if (ev.won) {
      this.events.onWin?.(this.state);
      return;
    }
    if (ev.died) {
      this.events.onDeath?.(this.state);
      this.attempts++;
      this.respawn();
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
    return {
      x: this.prevX + (p.x - this.prevX) * alpha,
      y: this.prevY + (p.y - this.prevY) * alpha,
      rotation: this.prevRot + (p.rotation - this.prevRot) * alpha,
    };
  }

  get progress(): number {
    return Math.max(0, Math.min(1, this.state.player.x / this.state.finishX));
  }

  get finished(): boolean {
    return this.state.player.won;
  }

  checkpointXs(): number[] {
    return this.checkpoints.map((c) => c.player.x);
  }
}
