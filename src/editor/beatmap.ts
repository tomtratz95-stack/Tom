/**
 * Beat/space mapping and BPM detection for auto-beatmapping.
 *
 * The player moves at a constant `BASE_SPEED * speed` cells/second, so a moment
 * in the music maps to a world X and vice-versa. Snapping obstacle X positions
 * to beat Xs locks the level to the track.
 */

import { BASE_SPEED } from '../game/constants';

export function beatDuration(bpm: number): number {
  return 60 / bpm;
}

/** World X reached at song time `t` (seconds). */
export function timeToX(t: number, speed: number, offset = 0): number {
  return (t - offset) * BASE_SPEED * speed;
}

/** Song time (seconds) at world X. */
export function xToTime(x: number, speed: number, offset = 0): number {
  return x / (BASE_SPEED * speed) + offset;
}

/** World X of beat index `i`. */
export function beatX(i: number, bpm: number, speed: number, offset = 0): number {
  return timeToX(i * beatDuration(bpm), speed, offset);
}

/** Nearest beat X to a given world X, subdivided into `division` per beat. */
export function nearestBeatX(
  x: number,
  bpm: number,
  speed: number,
  division = 1,
  offset = 0,
): number {
  const t = xToTime(x, speed, offset);
  const beats = t / beatDuration(bpm);
  const snappedBeats = Math.round(beats * division) / division;
  return beatX(snappedBeats, bpm, speed, offset);
}

/** Return a copy of `xs` snapped to the beat grid. */
export function snapXsToBeat(
  xs: number[],
  bpm: number,
  speed: number,
  division = 1,
  offset = 0,
): number[] {
  return xs.map((x) => nearestBeatX(x, bpm, speed, division, offset));
}

/**
 * Estimate BPM from mono PCM by autocorrelating an onset envelope.
 * Good enough to lock the editor grid to an imported track.
 */
export function detectBPM(
  samples: Float32Array,
  sampleRate: number,
  min = 70,
  max = 180,
): number {
  const hop = 512;
  const win = 1024;
  const frames = Math.floor((samples.length - win) / hop);
  if (frames < 8) return 120;

  // Onset envelope: positive frame-to-frame energy change.
  const onset = new Float32Array(frames);
  let prevEnergy = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const start = f * hop;
    for (let i = 0; i < win; i++) {
      const s = samples[start + i];
      e += s * s;
    }
    onset[f] = Math.max(0, e - prevEnergy);
    prevEnergy = e;
  }

  const framesPerSec = sampleRate / hop;
  const lagMin = Math.floor((60 / max) * framesPerSec);
  const lagMax = Math.ceil((60 / min) * framesPerSec);

  let bestLag = lagMin;
  let bestScore = -Infinity;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < frames; i++) sum += onset[i] * onset[i + lag];
    if (sum > bestScore) {
      bestScore = sum;
      bestLag = lag;
    }
  }
  const bpm = (60 * framesPerSec) / bestLag;
  return Math.round(bpm);
}
