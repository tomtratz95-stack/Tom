/**
 * Ghost replays. Because the simulation is deterministic, a run is fully
 * described by its per-tick input sequence: replaying the same inputs through
 * the same colliders reproduces the exact run. We store one byte per tick
 * (bit0 = hold, bit1 = pressed) — tiny and exact.
 */

import type { InputFrame } from '../engine/input';
import { buildColliders, type LevelColliders } from './collision';
import type { LevelData } from './level';
import { createSimState, type SimState } from './state';
import { stepSim } from './simulation';

export interface Replay {
  version: 1;
  ticks: number;
  won: boolean;
  finalX: number;
  /** One code per tick: bit0 hold, bit1 pressed. */
  codes: number[];
}

export function encodeFrame(f: InputFrame): number {
  return (f.hold ? 1 : 0) | (f.pressed ? 2 : 0);
}

export function decodeFrame(code: number): InputFrame {
  return { hold: (code & 1) !== 0, pressed: (code & 2) !== 0 };
}

/** True if `a` is a better run than `b` (further, or faster if both won). */
export function isBetterReplay(a: Replay, b: Replay | undefined): boolean {
  if (!b) return true;
  if (a.won && !b.won) return true;
  if (!a.won && b.won) return false;
  if (a.won && b.won) return a.ticks < b.ticks;
  return a.finalX > b.finalX;
}

/**
 * Replays a stored run alongside a live one to produce a ghost. Steps its own
 * private SimState; when its inputs run out (or it dies) it freezes.
 */
export class ReplayGhost {
  private state: SimState;
  private colliders: LevelColliders;
  private level: LevelData;
  private replay: Replay;
  private i = 0;
  done = false;
  prevX = 0;
  prevY = 0;

  constructor(level: LevelData, replay: Replay) {
    this.level = level;
    this.replay = replay;
    this.colliders = buildColliders(level);
    this.state = createSimState(level);
  }

  reset(): void {
    this.state = createSimState(this.level);
    this.i = 0;
    this.done = false;
  }

  step(dt: number): void {
    if (this.done) return;
    this.prevX = this.state.player.x;
    this.prevY = this.state.player.y;
    const code = this.replay.codes[this.i++] ?? 0;
    stepSim(this.state, this.colliders, decodeFrame(code), dt);
    if (this.i >= this.replay.codes.length || !this.state.player.alive) this.done = true;
  }

  get player() {
    return this.state.player;
  }

  interpolated(alpha: number): { x: number; y: number; rotation: number } {
    const p = this.state.player;
    if (this.done) return { x: p.x, y: p.y, rotation: p.rotation };
    return {
      x: this.prevX + (p.x - this.prevX) * alpha,
      y: this.prevY + (p.y - this.prevY) * alpha,
      rotation: p.rotation,
    };
  }
}

/**
 * Convenience for tests/tools: run a replay to completion from a fresh state
 * and return the resulting state.
 */
export function runReplay(level: LevelData, replay: Replay): SimState {
  const colliders = buildColliders(level);
  const state = createSimState(level);
  const dt = 1 / 240;
  for (let i = 0; i < replay.codes.length; i++) {
    stepSim(state, colliders, decodeFrame(replay.codes[i]), dt);
  }
  return state;
}
