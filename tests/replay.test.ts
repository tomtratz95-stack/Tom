import { describe, it, expect } from 'vitest';
import { FIXED_DT } from '../src/engine/loop';
import type { InputFrame } from '../src/engine/input';
import { parseLevel } from '../src/game/level';
import { buildColliders } from '../src/game/collision';
import { createSimState } from '../src/game/state';
import { stepSim } from '../src/game/simulation';
import { encodeFrame, decodeFrame, isBetterReplay, runReplay, type Replay } from '../src/game/replay';
import { findHotspots, suggestCheckpoints, heatmapMax, type Heatmap } from '../src/game/adaptive';
import test01 from '../src/data/levels/test-01.json';

describe('replay encoding', () => {
  it('round-trips frames', () => {
    const frames: InputFrame[] = [
      { hold: false, pressed: false },
      { hold: true, pressed: false },
      { hold: false, pressed: true },
      { hold: true, pressed: true },
    ];
    for (const f of frames) expect(decodeFrame(encodeFrame(f))).toEqual(f);
  });
});

describe('ghost replay determinism', () => {
  it('reproduces a recorded run exactly', () => {
    const level = parseLevel(test01);
    const colliders = buildColliders(level);
    const state = createSimState(level);
    const codes: number[] = [];
    const script = (i: number): InputFrame => ({ hold: false, pressed: i % 30 === 0 });

    for (let i = 0; i < 600; i++) {
      const frame = script(i);
      codes.push(encodeFrame(frame));
      stepSim(state, colliders, frame, FIXED_DT);
      if (!state.player.alive || state.player.won) break;
    }

    const replay: Replay = {
      version: 1,
      ticks: codes.length,
      won: state.player.won,
      finalX: state.player.x,
      codes,
    };
    const reproduced = runReplay(level, replay);
    expect(reproduced.player.x).toBe(state.player.x);
    expect(reproduced.player.y).toBe(state.player.y);
    expect(reproduced.player.alive).toBe(state.player.alive);
    expect(reproduced.player.won).toBe(state.player.won);
  });
});

describe('isBetterReplay', () => {
  const base = (o: Partial<Replay>): Replay => ({ version: 1, ticks: 100, won: false, finalX: 10, codes: [], ...o });

  it('prefers any run over nothing', () => {
    expect(isBetterReplay(base({}), undefined)).toBe(true);
  });
  it('prefers a win over a loss', () => {
    expect(isBetterReplay(base({ won: true }), base({ won: false }))).toBe(true);
    expect(isBetterReplay(base({ won: false }), base({ won: true }))).toBe(false);
  });
  it('prefers the faster of two wins', () => {
    expect(isBetterReplay(base({ won: true, ticks: 80 }), base({ won: true, ticks: 100 }))).toBe(true);
  });
  it('prefers the further of two losses', () => {
    expect(isBetterReplay(base({ finalX: 40 }), base({ finalX: 30 }))).toBe(true);
  });
});

describe('adaptive practice', () => {
  it('finds the max bucket', () => {
    expect(heatmapMax({ 5: 2, 9: 7, 12: 3 })).toBe(7);
  });

  it('clusters adjacent hotspots and ignores noise', () => {
    const heat: Heatmap = { 10: 8, 11: 6, 12: 7, 30: 1, 50: 9, 51: 5 };
    const spots = findHotspots(heat, 0.4, 3);
    // Two clusters: around 10-12 and around 50-51; the lone death at 30 is noise.
    expect(spots).toHaveLength(2);
    expect(spots[0].start).toBe(10);
    expect(spots[1].start).toBe(50);
  });

  it('suggests checkpoints a lead-distance before each hotspot', () => {
    const heat: Heatmap = { 20: 10, 21: 8 };
    const xs = suggestCheckpoints(heat, 4, 0.4, 3);
    expect(xs).toEqual([16]);
  });

  it('returns nothing when there are too few deaths', () => {
    expect(suggestCheckpoints({ 5: 1, 6: 1 }, 4, 0.4, 3)).toEqual([]);
  });
});
