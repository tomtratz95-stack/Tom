/**
 * Simulation state. Kept as plain data (no methods) so it can be cloned,
 * snapshotted for checkpoints, and reproduced deterministically for replays.
 */

import type { GameModeId, LevelData } from './level';
import { GROUND_Y, PLAYER_HALF } from './constants';

export type GravityDir = 1 | -1;

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mode: GameModeId;
  gravityDir: GravityDir;
  speedMult: number;
  onGround: boolean;
  /** Visual rotation (radians). Not part of collision. */
  rotation: number;
  /** Coyote timer: >0 means a jump is still allowed just after leaving ground. */
  coyote: number;
  /** Jump buffer timer: >0 means a queued press waiting to be consumed. */
  buffer: number;
  /** Half-extent of the (fair) collision box. */
  half: number;
  alive: boolean;
  won: boolean;
}

export interface SimState {
  player: PlayerState;
  /** Simulation time in seconds (tick * FIXED_DT). */
  time: number;
  tick: number;
  finishX: number;
  /** Trigger colliders already consumed this run (by index). */
  usedTriggers: Set<number>;
}

export function createSimState(level: LevelData): SimState {
  return {
    player: {
      x: 0,
      y: GROUND_Y + PLAYER_HALF,
      vx: 0,
      vy: 0,
      mode: level.startMode,
      gravityDir: 1,
      speedMult: level.speed,
      onGround: true,
      rotation: 0,
      coyote: 0,
      buffer: 0,
      half: PLAYER_HALF,
      alive: true,
      won: false,
    },
    time: 0,
    tick: 0,
    finishX: level.finishX ?? 9999,
    usedTriggers: new Set(),
  };
}

/** Deep-ish clone for checkpoint snapshots. */
export function cloneSimState(s: SimState): SimState {
  return {
    player: { ...s.player },
    time: s.time,
    tick: s.tick,
    finishX: s.finishX,
    usedTriggers: new Set(s.usedTriggers),
  };
}
