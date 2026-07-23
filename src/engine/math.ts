/** Small math helpers used across engine and game. Pure, dependency-free. */

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Axis-aligned bounding box. x,y is the CENTER; hw,hh are half-extents. */
export interface AABB {
  x: number;
  y: number;
  hw: number;
  hh: number;
}

export const aabb = (x: number, y: number, hw: number, hh: number): AABB => ({ x, y, hw, hh });

/** True when the two boxes overlap (touching edges do not count as overlap). */
export function overlaps(a: AABB, b: AABB): boolean {
  return (
    Math.abs(a.x - b.x) < a.hw + b.hw &&
    Math.abs(a.y - b.y) < a.hh + b.hh
  );
}

/** Signed overlap depth on each axis (positive when overlapping). */
export function overlapDepth(a: AABB, b: AABB): { x: number; y: number } {
  return {
    x: a.hw + b.hw - Math.abs(a.x - b.x),
    y: a.hh + b.hh - Math.abs(a.y - b.y),
  };
}

/** Point-in-box test. */
export function pointInAABB(px: number, py: number, b: AABB): boolean {
  return Math.abs(px - b.x) <= b.hw && Math.abs(py - b.y) <= b.hh;
}

/** Distance from a point to the nearest edge of a box (0 if inside). */
export function boxContains(b: AABB, px: number, py: number): boolean {
  return pointInAABB(px, py, b);
}
