/**
 * Death-heatmap analysis and adaptive checkpoint suggestions.
 *
 * The heatmap is a sparse map of {floor(x) -> death count}. Hotspots (buckets
 * whose count is a large fraction of the worst bucket) are clustered, and a
 * checkpoint is suggested a little BEFORE each cluster so the player can
 * rehearse the run-up, not just the failure point.
 */

export type Heatmap = Record<number, number>;

export interface Hotspot {
  start: number;
  end: number;
  count: number;
}

export function heatmapMax(heat: Heatmap): number {
  let m = 0;
  for (const k in heat) m = Math.max(m, heat[k]);
  return m;
}

/**
 * Cluster adjacent high-death buckets. `relThreshold` is the fraction of the
 * peak bucket a bucket must reach to count; `gap` bridges small dead zones.
 */
export function findHotspots(heat: Heatmap, relThreshold = 0.4, minDeaths = 3, gap = 2): Hotspot[] {
  const peak = heatmapMax(heat);
  if (peak < minDeaths) return [];
  const cut = Math.max(minDeaths, peak * relThreshold);
  const xs = Object.keys(heat)
    .map(Number)
    .filter((x) => heat[x] >= cut)
    .sort((a, b) => a - b);
  if (xs.length === 0) return [];

  const spots: Hotspot[] = [];
  let start = xs[0];
  let prev = xs[0];
  let count = heat[xs[0]];
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i];
    if (x - prev <= gap + 1) {
      count += heat[x];
    } else {
      spots.push({ start, end: prev, count });
      start = x;
      count = heat[x];
    }
    prev = x;
  }
  spots.push({ start, end: prev, count });
  return spots;
}

/**
 * Suggested checkpoint X positions: `lead` cells before each hotspot, clamped
 * to >= 0 and de-duplicated. Sorted ascending.
 */
export function suggestCheckpoints(heat: Heatmap, lead = 4, relThreshold = 0.4, minDeaths = 3): number[] {
  const spots = findHotspots(heat, relThreshold, minDeaths);
  const out: number[] = [];
  for (const s of spots) {
    const x = Math.max(0, Math.round(s.start - lead));
    if (out.length === 0 || Math.abs(out[out.length - 1] - x) > 1) out.push(x);
  }
  return out;
}
