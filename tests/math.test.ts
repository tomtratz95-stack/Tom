import { describe, it, expect } from 'vitest';
import { aabb, overlaps, overlapDepth, pointInAABB, clamp, lerp } from '../src/engine/math';

describe('math helpers', () => {
  it('clamp bounds values', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('lerp interpolates', () => {
    expect(lerp(0, 10, 0.5)).toBe(5);
    expect(lerp(2, 4, 0)).toBe(2);
    expect(lerp(2, 4, 1)).toBe(4);
  });

  it('overlaps detects intersection but not edge-touching', () => {
    const a = aabb(0, 0, 1, 1);
    expect(overlaps(a, aabb(1.5, 0, 1, 1))).toBe(true);
    // Exactly touching edges do not count.
    expect(overlaps(a, aabb(2, 0, 1, 1))).toBe(false);
    expect(overlaps(a, aabb(3, 0, 1, 1))).toBe(false);
  });

  it('overlapDepth returns positive penetration when overlapping', () => {
    const d = overlapDepth(aabb(0, 0, 1, 1), aabb(1, 0, 1, 1));
    expect(d.x).toBeCloseTo(1);
    expect(d.y).toBeCloseTo(2);
  });

  it('pointInAABB works inclusively on edges', () => {
    const b = aabb(0, 0, 1, 1);
    expect(pointInAABB(0, 0, b)).toBe(true);
    expect(pointInAABB(1, 1, b)).toBe(true);
    expect(pointInAABB(1.01, 0, b)).toBe(false);
  });
});
