/**
 * Static collider extraction from a level plus AABB tests.
 *
 * Colliders are precomputed once per level (immutable) and sorted by X, so the
 * per-tick collision scan only needs to look at objects near the player.
 */

import { aabb, overlaps, type AABB } from '../engine/math';
import type { LevelData, LevelObject } from './level';

export const enum ColliderKind {
  Solid, // blocks: stand on top, deadly on the side/underside
  Hazard, // spikes: deadly on contact
  Trigger, // portals / pads / orbs: fire an effect
}

export interface PlatformMeta {
  path: [number, number][];
  period: number;
  w: number;
  h: number;
}

export interface Collider {
  kind: ColliderKind;
  box: AABB;
  /** The source object (for triggers we need its data). */
  obj: LevelObject;
  /** Stable id for trigger colliders (so each fires once per pass). -1 otherwise. */
  triggerId: number;
  /** Present on moving platforms; drives time-based repositioning. */
  platform?: PlatformMeta;
}

export interface LevelColliders {
  solids: Collider[];
  hazards: Collider[];
  triggers: Collider[];
  /** All colliders sorted ascending by left edge for windowed scanning. */
  all: Collider[];
}

/** Spikes use a hitbox noticeably smaller than the drawn triangle (fair play). */
const SPIKE_HALF = 0.32;
const SPIKE_H = 0.28;

/** Orbs/pads have generous trigger boxes so timing feels forgiving. */
const ORB_HALF = 0.6;
const PAD_HALF_W = 0.5;
const PAD_HALF_H = 0.25;
const PORTAL_HALF_W = 0.5;
const PORTAL_HALF_H = 1.4;

// Object `y` is the BASE line (bottom edge). Objects that sit on the ground
// grow upward from y; floating triggers occupy the cell [y, y+1].
function boxFor(obj: LevelObject): { box: AABB; kind: ColliderKind } {
  switch (obj.type) {
    case 'block': {
      const w = obj.w ?? 1;
      const h = obj.h ?? 1;
      return { box: aabb(obj.x, obj.y + h / 2, w / 2, h / 2), kind: ColliderKind.Solid };
    }
    case 'platform': {
      const w = obj.w ?? 1;
      const h = obj.h ?? 1;
      return { box: aabb(obj.x, obj.y + h / 2, w / 2, h / 2), kind: ColliderKind.Solid };
    }
    case 'spike':
      return { box: aabb(obj.x, obj.y + SPIKE_H, SPIKE_HALF, SPIKE_H), kind: ColliderKind.Hazard };
    case 'orb':
      return { box: aabb(obj.x, obj.y + 0.5, ORB_HALF, ORB_HALF), kind: ColliderKind.Trigger };
    case 'pad':
      return { box: aabb(obj.x, obj.y + PAD_HALF_H, PAD_HALF_W, PAD_HALF_H), kind: ColliderKind.Trigger };
    case 'portal':
      return { box: aabb(obj.x, obj.y + 1, PORTAL_HALF_W, PORTAL_HALF_H), kind: ColliderKind.Trigger };
  }
}

export function buildColliders(level: LevelData): LevelColliders {
  const solids: Collider[] = [];
  const hazards: Collider[] = [];
  const triggers: Collider[] = [];
  const all: Collider[] = [];

  let triggerId = 0;
  for (const obj of level.objects) {
    const { box, kind } = boxFor(obj);
    const c: Collider = { kind, box, obj, triggerId: -1 };
    if (obj.type === 'platform') {
      c.platform = { path: obj.path, period: obj.period, w: obj.w ?? 1, h: obj.h ?? 1 };
    }
    all.push(c);
    if (kind === ColliderKind.Solid) solids.push(c);
    else if (kind === ColliderKind.Hazard) hazards.push(c);
    else {
      c.triggerId = triggerId++;
      triggers.push(c);
    }
  }

  all.sort((a, b) => a.box.x - a.box.hw - (b.box.x - b.box.hw));
  return { solids, hazards, triggers, all };
}

/**
 * Base (x, y) of a platform at time `t`. The path is traversed forward over
 * `period` seconds, then reversed (ping-pong), so a two-point path oscillates.
 */
export function platformPos(meta: PlatformMeta, t: number): { x: number; y: number } {
  const { path, period } = meta;
  if (path.length === 1 || period <= 0) return { x: path[0][0], y: path[0][1] };
  const phase = (((t % (2 * period)) + 2 * period) % (2 * period)) / period; // 0..2
  const u = phase <= 1 ? phase : 2 - phase; // triangle 0..1..0
  const seg = u * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(seg));
  const f = seg - i;
  return {
    x: path[i][0] + (path[i + 1][0] - path[i][0]) * f,
    y: path[i][1] + (path[i + 1][1] - path[i][1]) * f,
  };
}

/** Reposition a platform collider's box to reflect time `t`. */
export function positionPlatform(c: Collider, t: number): void {
  if (!c.platform) return;
  const p = platformPos(c.platform, t);
  c.box.x = p.x;
  c.box.y = p.y + c.platform.h / 2;
}

/** True when a player box hits the deadly part of a static collider. */
export function boxesOverlap(a: AABB, b: AABB): boolean {
  return overlaps(a, b);
}
