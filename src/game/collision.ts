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

export interface Collider {
  kind: ColliderKind;
  box: AABB;
  /** The source object (for triggers we need its data). */
  obj: LevelObject;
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

  for (const obj of level.objects) {
    const { box, kind } = boxFor(obj);
    const c: Collider = { kind, box, obj };
    all.push(c);
    if (kind === ColliderKind.Solid) solids.push(c);
    else if (kind === ColliderKind.Hazard) hazards.push(c);
    else triggers.push(c);
  }

  all.sort((a, b) => a.box.x - a.box.hw - (b.box.x - b.box.hw));
  return { solids, hazards, triggers, all };
}

/** True when a player box hits the deadly part of a static collider. */
export function boxesOverlap(a: AABB, b: AABB): boolean {
  return overlaps(a, b);
}
