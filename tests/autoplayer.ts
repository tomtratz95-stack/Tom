/**
 * A tiny deterministic auto-player used by tests to prove a level is beatable
 * with fair physics. It jumps when a hazard or a ground-level wall is close
 * ahead — the same read a human makes. Because the simulation is deterministic,
 * this doubles as a regression guard for physics/collision changes.
 */

import { FIXED_DT } from '../src/engine/loop';
import type { InputFrame } from '../src/engine/input';
import { ColliderKind, type LevelColliders } from '../src/game/collision';
import type { LevelData } from '../src/game/level';
import { buildColliders } from '../src/game/collision';
import { createSimState, type SimState } from '../src/game/state';
import { stepSim } from '../src/game/simulation';

/** Tuned so the jump arc centers on an obstacle (fair last-moment timing). */
const LOOKAHEAD = 2.0;

function shouldJump(state: SimState, colliders: LevelColliders): boolean {
  const p = state.player;
  if (!p.onGround) return false;
  const scan = (list: typeof colliders.solids) => {
    for (const c of list) {
      const left = c.box.x - c.box.hw;
      if (left < p.x + 0.1 || left > p.x + LOOKAHEAD) continue;
      if (c.kind === ColliderKind.Hazard) return true;
      const bottom = c.box.y - c.box.hh;
      const top = c.box.y + c.box.hh;
      if (c.kind === ColliderKind.Solid && bottom <= 0.5 && top > 0.5) return true;
    }
    return false;
  };
  return scan(colliders.hazards) || scan(colliders.solids);
}

export interface AutoPlayResult {
  won: boolean;
  died: boolean;
  ticks: number;
  finalX: number;
}

export function autoPlay(level: LevelData, maxSeconds = 60): AutoPlayResult {
  const colliders = buildColliders(level);
  const state = createSimState(level);
  const maxTicks = Math.ceil(maxSeconds / FIXED_DT);

  for (let i = 0; i < maxTicks; i++) {
    const jump = shouldJump(state, colliders);
    const frame: InputFrame = { hold: false, pressed: jump };
    const ev = stepSim(state, colliders, frame, FIXED_DT);
    if (ev.won) return { won: true, died: false, ticks: i + 1, finalX: state.player.x };
    if (ev.died) return { won: false, died: true, ticks: i + 1, finalX: state.player.x };
  }
  return { won: false, died: false, ticks: maxTicks, finalX: state.player.x };
}
