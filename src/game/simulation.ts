/**
 * The deterministic simulation step — the single source of truth for physics.
 *
 * `stepSim` is a pure function of (state, colliders, input, dt): given the same
 * inputs it always produces the same state mutation. That property is what
 * makes unit-testing and ghost replays (M4) possible. Rendering never touches
 * these numbers except to read them.
 *
 * Each game mode (cube/ship/ball/ufo/wave) supplies its own vertical control;
 * collision resolution and trigger effects (portals/pads/orbs) are shared.
 */

import { aabb, clamp, overlaps } from '../engine/math';
import type { InputFrame } from '../engine/input';
import {
  BALL_GRAVITY,
  BALL_MAX_FALL,
  BALL_ROLL,
  BASE_SPEED,
  CEILING_Y,
  COYOTE_TIME,
  CUBE_SPIN,
  GRAVITY,
  GROUND_Y,
  JUMP_BUFFER,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  ORB_IMPULSE,
  PAD_IMPULSE,
  SHIP_GRAVITY,
  SHIP_MAX_VY,
  SHIP_ROT_MAX,
  SHIP_THRUST,
  UFO_FLAP,
  UFO_GRAVITY,
  UFO_MAX_FALL,
  WAVE_SLOPE,
} from './constants';
import { platformPos, positionPlatform, type LevelColliders } from './collision';
import type { OrbObject, PadObject, PortalObject } from './level';
import type { PlayerState, SimState } from './state';

/** What happened during a step — consumed by the renderer for FX/audio. */
export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  died: boolean;
  won: boolean;
  pad: boolean;
  orb: boolean;
  portal: boolean;
}

const QUARTER = Math.PI / 2;
/** Landing tolerance: feet at/above a surface top within this snap to it. */
const LAND_TOL = 0.06;

function emptyEvents(): StepEvents {
  return { jumped: false, landed: false, died: false, won: false, pad: false, orb: false, portal: false };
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

  // Vertical control (mode-specific).
  switch (p.mode) {
    case 'cube':
      stepCube(p, input, dt, ev);
      break;
    case 'ship':
      stepShip(p, input, dt);
      break;
    case 'ball':
      stepBall(p, input, dt, ev);
      break;
    case 'ufo':
      stepUfo(p, input, dt, ev);
      break;
    case 'wave':
      stepWave(p, input, dt, speed);
      break;
  }

  resolveCollisions(state, colliders, prevY, ev, dt);
  if (p.alive) processTriggers(state, colliders, input, ev);

  if (p.alive && p.x >= state.finishX && !p.won) {
    p.won = true;
    ev.won = true;
  }

  state.time += dt;
  state.tick++;
  return ev;
}

// --- mode controls -------------------------------------------------------

function stepCube(p: PlayerState, input: InputFrame, dt: number, ev: StepEvents): void {
  const g = p.gravityDir;
  const wantJump = p.buffer > 0 || input.hold;
  if (wantJump && (p.onGround || p.coyote > 0)) {
    p.vy = JUMP_VELOCITY * g;
    p.onGround = false;
    p.coyote = 0;
    p.buffer = 0;
    ev.jumped = true;
  }
  p.vy -= GRAVITY * g * dt;
  clampFall(p, MAX_FALL_SPEED);
  p.y += p.vy * dt;
  if (!p.onGround) p.rotation += CUBE_SPIN * dt * g;
}

function stepShip(p: PlayerState, input: InputFrame, dt: number): void {
  const g = p.gravityDir;
  if (input.hold) p.vy += SHIP_THRUST * g * dt;
  p.vy -= SHIP_GRAVITY * g * dt;
  p.vy = clamp(p.vy, -SHIP_MAX_VY, SHIP_MAX_VY);
  p.y += p.vy * dt;
  p.rotation = clamp(p.vy / SHIP_MAX_VY, -1, 1) * SHIP_ROT_MAX * g;
}

function stepBall(p: PlayerState, input: InputFrame, dt: number, ev: StepEvents): void {
  // Tap flips gravity when grounded (the ball "switches" surfaces).
  if ((p.buffer > 0 || input.pressed) && p.onGround) {
    p.gravityDir = (p.gravityDir * -1) as 1 | -1;
    p.onGround = false;
    p.buffer = 0;
    ev.jumped = true;
  }
  const g = p.gravityDir;
  p.vy -= BALL_GRAVITY * g * dt;
  clampFall(p, BALL_MAX_FALL);
  p.y += p.vy * dt;
  p.rotation += BALL_ROLL * dt; // visual roll
}

function stepUfo(p: PlayerState, input: InputFrame, dt: number, ev: StepEvents): void {
  const g = p.gravityDir;
  if (p.buffer > 0 || input.pressed) {
    p.vy = UFO_FLAP * g;
    p.buffer = 0;
    ev.jumped = true;
  }
  p.vy -= UFO_GRAVITY * g * dt;
  clampFall(p, UFO_MAX_FALL);
  p.y += p.vy * dt;
  p.rotation = clamp(p.vy / UFO_MAX_FALL, -1, 1) * 0.35 * g;
}

function stepWave(p: PlayerState, input: InputFrame, dt: number, speed: number): void {
  // No gravity: constant diagonal glide, direction from hold.
  const dir = input.hold ? 1 : -1;
  p.vy = dir * speed * WAVE_SLOPE * p.gravityDir;
  p.y += p.vy * dt;
  p.rotation = dir * QUARTER * 0.5 * p.gravityDir;
}

/** Horizontal distance a platform moved over the last tick (to carry a rider). */
function platformDx(c: { platform?: { path: [number, number][]; period: number } }, time: number, dt: number): number {
  if (!c.platform) return 0;
  return platformPos(c.platform as any, time).x - platformPos(c.platform as any, time - dt).x;
}

function clampFall(p: PlayerState, maxFall: number): void {
  if (p.gravityDir === 1) p.vy = Math.max(p.vy, -maxFall);
  else p.vy = Math.min(p.vy, maxFall);
}

// --- collision -----------------------------------------------------------

function resolveCollisions(
  state: SimState,
  colliders: LevelColliders,
  prevY: number,
  ev: StepEvents,
  dt: number,
): void {
  const p = state.player;
  const g = p.gravityDir;
  const half = p.half;
  const wasGround = p.onGround;
  p.onGround = false;

  // Advance moving platforms to the current sim time before testing them.
  const time = state.time;
  for (const c of colliders.solids) {
    if (c.platform) positionPlatform(c, time);
  }

  // Floor & ceiling are always SAFE clamps (flying modes ride them).
  let touchedFloor = false;
  let touchedCeiling = false;
  if (p.y - half <= GROUND_Y) {
    p.y = GROUND_Y + half;
    if (p.vy < 0) p.vy = 0;
    touchedFloor = true;
  }
  if (p.y + half >= CEILING_Y) {
    p.y = CEILING_Y - half;
    if (p.vy > 0) p.vy = 0;
    touchedCeiling = true;
  }
  if ((g === 1 && touchedFloor) || (g === -1 && touchedCeiling)) p.onGround = true;

  // Solid blocks: land on the gravity-facing side, die on any other contact.
  const pbox = aabb(p.x, p.y, half, half);
  for (const c of colliders.solids) {
    if (c.box.x - c.box.hw > p.x + half + 1) continue;
    if (c.box.x + c.box.hw < p.x - half - 1) continue;
    if (!overlaps(pbox, c.box)) continue;

    const top = c.box.y + c.box.hh;
    const bottom = c.box.y - c.box.hh;
    // Moving platforms use a wider band so a rising platform can lift the
    // rider instead of reading as a lethal side hit.
    const tol = c.platform ? 0.35 : LAND_TOL;
    if (g === 1) {
      if (prevY - half >= top - tol && p.vy <= 0) {
        p.y = top + half;
        p.vy = 0;
        p.onGround = true;
        pbox.y = p.y;
        if (c.platform) p.x += platformDx(c, time, dt);
      } else {
        p.alive = false;
        ev.died = true;
        return;
      }
    } else {
      if (prevY + half <= bottom + tol && p.vy >= 0) {
        p.y = bottom - half;
        p.vy = 0;
        p.onGround = true;
        pbox.y = p.y;
        if (c.platform) p.x += platformDx(c, time, dt);
      } else {
        p.alive = false;
        ev.died = true;
        return;
      }
    }
  }

  // Hazards: any overlap kills.
  for (const c of colliders.hazards) {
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

  if (p.onGround && p.mode === 'cube') {
    p.rotation = Math.round(p.rotation / QUARTER) * QUARTER;
  }
}

// --- triggers: portals, pads, orbs ---------------------------------------

function processTriggers(
  state: SimState,
  colliders: LevelColliders,
  input: InputFrame,
  ev: StepEvents,
): void {
  const p = state.player;
  const pbox = aabb(p.x, p.y, p.half, p.half);
  for (const c of colliders.triggers) {
    if (c.box.x + c.box.hw < p.x - p.half) continue;
    if (c.box.x - c.box.hw > p.x + p.half) continue;
    if (!overlaps(pbox, c.box)) continue;

    const obj = c.obj;
    if (obj.type === 'orb') {
      if (!input.pressed || state.usedTriggers.has(c.triggerId)) continue;
      state.usedTriggers.add(c.triggerId);
      applyOrb(p, obj);
      p.buffer = 0;
      ev.orb = true;
    } else if (state.usedTriggers.has(c.triggerId)) {
      continue;
    } else if (obj.type === 'pad') {
      state.usedTriggers.add(c.triggerId);
      applyPad(p, obj);
      ev.pad = true;
    } else if (obj.type === 'portal') {
      state.usedTriggers.add(c.triggerId);
      applyPortal(p, obj);
      ev.portal = true;
    }
  }
}

function applyPortal(p: PlayerState, obj: PortalObject): void {
  if (obj.kind === 'mode') {
    p.mode = obj.value as PlayerState['mode'];
  } else if (obj.kind === 'gravity') {
    p.gravityDir = obj.value === 'flipped' ? -1 : 1;
  } else if (obj.kind === 'speed') {
    p.speedMult = obj.value as number;
  }
}

function applyPad(p: PlayerState, obj: PadObject): void {
  if (obj.power === 'blue') {
    p.gravityDir = (p.gravityDir * -1) as 1 | -1;
    p.vy = PAD_IMPULSE.blue * p.gravityDir;
  } else {
    p.vy = PAD_IMPULSE[obj.power] * p.gravityDir;
  }
  p.onGround = false;
}

function applyOrb(p: PlayerState, obj: OrbObject): void {
  if (obj.power === 'blue') {
    p.gravityDir = (p.gravityDir * -1) as 1 | -1;
    p.vy = ORB_IMPULSE.blue * p.gravityDir;
  } else {
    p.vy = ORB_IMPULSE[obj.power] * p.gravityDir;
  }
  p.onGround = false;
}
