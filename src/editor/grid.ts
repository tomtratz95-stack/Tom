/** Grid snapping helpers for the editor. Levels use integer-cell placement. */

/** Snap a value to the nearest multiple of `size`. */
export function snap(v: number, size = 1): number {
  return Math.round(v / size) * size;
}

/** Snap X down to keep objects non-negative and on the grid. */
export function snapX(v: number, size = 1): number {
  return Math.max(0, snap(v, size));
}

/** Snap Y and clamp to the playfield floor (0). */
export function snapY(v: number, size = 1): number {
  return Math.max(0, snap(v, size));
}
