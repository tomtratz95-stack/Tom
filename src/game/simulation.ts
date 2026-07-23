/**
 * The deterministic simulation step — the single source of truth for physics.
 *
 * `stepSim` is a pure function of (state, colliders, input, dt): given the same
 * inputs it always produces the same state mutation. That property is what
 * makes unit-testing and ghost replays (M4) possible. Rendering never touches
 * these numbers except to read them.
 *
 * In M1 only the cube mode is implemented; ship/ball/ufo/wave and trigger
 * effects (portals/pads/orbs) are added in M2 through the same step.
 */

import { aabb, overlaps } from '../engine/math';
import type { InputFrame } from '../engine/input';
import {
  BASE_SPEED,
  CEILING_Y,
  COYOTE_TIME,
  CUBE_SPIN,
  GRAVITY,
  GROUND_Y,
  JUMP_BUFFER,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
} from './constants';
import { ColliderKind, type LevelColliders } from './collision';
import type { SimState } from './state';

/** What happened during a step — consumed by the renderer for FX/audio. */
export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  died: boolean;
  won: boolean;
}

const QUARTER = Math.PI / 2;
/** Landing tolerance: feet at/above a surface top within this snap to it. */
const LAND_TOL = 0.06;

function emptyEvents(): StepEvents {
  return { jumped: false, landed: false, died: false, won: false };
}

export function stepSim(
  state: SimState,
  colliders: LevelColliders,
  input: InputFrame,
  dt: number,
): StepEvents {
  const ev = emptyEvents();
  const p = state.player;

  if (!p.alive || p.won) {
    state.time += dt;
    state.tick++;
    return ev;
  }

  // Timers.
  p.coyote = Math.max(0, p.coyote - dt);
  p.buffer = Math.max(0, p.buffer - dt);
  if (input.pressed) p.buffer = JUMP_BUFFER;

  // Horizontal auto-run (constant).
  const speed = BASE_SPEED * p.speedMult;
  p.x += speed * dt;

  const prevY = p.y;

  // Vertical control (mode-specific). M1: cube.
  stepCubeVertical(state, input, dt, ev);

  // Collision + hazards + win.
  resolveCollisions(state, colliders, prevY, ev);

  if (p.alive && p.x >= state.finishX && !p.won) {
    p.won = true;
    ev.won = true;
  }

  state.time += dt;
  state.tick++;
  return ev;
}

function stepCubeVertical(state: SimState, input: InputFrame, dt: number, ev: StepEvents): void {
  const p = state.player;
  const g = p.gravityDir;

  const wantJump = p.buffer > 0 || input.hold;
  const canJump = p.onGround || p.coyote > 0;
  if (wantJump && canJump) {
    p.vy = JUMP_VELOCITY * g;
    p.onGround = false;
    p.coyote = 0;
    p.buffer = 0;
    ev.jumped = true;
  }

  // Gravity (sign depends on gravity direction).
  p.vy -= GRAVITY * g * dt;
  if (g === 1) p.vy = Math.max(p.vy, -MAX_FALL_SPEED);
  else p.vy = Math.min(p.vy, MAX_FALL_SPEED);

  p.y += p.vy * dt;

  if (!p.onGround) p.rotation += CUBE_SPIN * dt * g;
}

function resolveCollisions(
  state: SimState,
  colliders: LevelColliders,
  prevY: number,
  ev: StepEvents,
): void {
  const p = state.player;
  const g = p.gravityDir;
  const half = p.half;
  const wasGround = p.onGround;
  p.onGround = false;

  // Ground / ceiling plane.
  if (g === 1) {
    if (p.y - half <= GROUND_Y) {
      p.y = GROUND_Y + half;
      if (p.vy < 0) p.vy = 0;
      p.onGround = true;
    }
  } else {
    if (p.y + half >= CEILING_Y) {
      p.y = CEILING_Y - half;
      if (p.vy > 0) p.vy = 0;
      p.onGround = true;
    }
  }

  // Solid blocks: land on the gravity-facing side, die on any other contact.
  const pbox = aabb(p.x, p.y, half, half);
  for (const c of colliders.solids) {
    const left = c.box.x - c.box.hw;
    if (left > p.x + half + 1) continue;
    if (c.box.x + c.box.hw < p.x - half - 1) continue;
    if (!overlaps(pbox, c.box)) continue;

    const top = c.box.y + c.box.hh;
    const bottom = c.box.y - c.box.hh;
    if (g === 1) {
      if (prevY - half >= top - LAND_TOL && p.vy <= 0) {
        p.y = top + half;
        p.vy = 0;
        p.onGround = true;
        pbox.y = p.y;
      } else {
        p.alive = false;
        ev.died = true;
        return;
      }
    } else {
      if (prevY + half <= bottom + LAND_TOL && p.vy >= 0) {
        p.y = bottom - half;
        p.vy = 0;
        p.onGround = true;
        pbox.y = p.y;
      } else {
        p.alive = false;
        ev.died = true;
        return;
      }
    }
  }

  // Hazards: any overlap kills.
  for (const c of colliders.hazards) {
    if (c.kind !== ColliderKind.Hazard) continue;
    if (c.box.x + c.box.hw < p.x - half - 1) continue;
    if (c.box.x - c.box.hw > p.x + half + 1) continue;
    if (overlaps(pbox, c.box)) {
      p.alive = false;
      ev.died = true;
      return;
    }
  }

  if (wasGround && !p.onGround) p.coyote = COYOTE_TIME;
  if (!wasGround && p.onGround) ev.landed = true;

  if (p.onGround) {
    p.rotation = Math.round(p.rotation / QUARTER) * QUARTER;
  }
}
