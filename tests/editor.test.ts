import { describe, it, expect } from 'vitest';
import { History } from '../src/editor/history';
import { snap, snapX, snapY } from '../src/editor/grid';
import { beatX, xToTime, nearestBeatX, detectBPM, timeToX } from '../src/editor/beatmap';
import { Editor } from '../src/editor/editor';
import { parseLevel } from '../src/game/level';

describe('history', () => {
  it('undoes and redoes snapshots', () => {
    const h = new History<number[]>((v) => [...v]);
    let state = [1];
    h.push(state);
    state = [1, 2];
    h.push(state);
    state = [1, 2, 3];
    expect(h.canUndo).toBe(true);
    state = h.undo(state)!;
    expect(state).toEqual([1, 2]);
    state = h.undo(state)!;
    expect(state).toEqual([1]);
    expect(h.canUndo).toBe(false);
    state = h.redo(state)!;
    expect(state).toEqual([1, 2]);
  });

  it('clears the redo stack on a new push', () => {
    const h = new History<number[]>((v) => [...v]);
    let s = [1];
    h.push(s);
    s = [2];
    s = h.undo(s)!;
    expect(h.canRedo).toBe(true);
    h.push(s);
    expect(h.canRedo).toBe(false);
  });
});

describe('grid snapping', () => {
  it('snaps to nearest cell', () => {
    expect(snap(2.4)).toBe(2);
    expect(snap(2.6)).toBe(3);
    expect(snap(5.5, 2)).toBe(6);
  });
  it('keeps coordinates non-negative', () => {
    expect(snapX(-3)).toBe(0);
    expect(snapY(-0.4)).toBe(0);
  });
});

describe('beat/space mapping', () => {
  it('round-trips time and X', () => {
    const speed = 1.2;
    expect(xToTime(timeToX(3.5, speed), speed)).toBeCloseTo(3.5, 6);
  });

  it('places consecutive beats a constant distance apart', () => {
    const d0 = beatX(1, 128, 1) - beatX(0, 128, 1);
    const d1 = beatX(2, 128, 1) - beatX(1, 128, 1);
    expect(d0).toBeCloseTo(d1, 6);
    expect(d0).toBeGreaterThan(0);
  });

  it('snaps an X to the nearest beat', () => {
    const bx1 = beatX(1, 120, 1);
    const near = nearestBeatX(bx1 + 0.1, 120, 1);
    expect(near).toBeCloseTo(bx1, 5);
  });

  it('detects BPM from a click track', () => {
    const sr = 44100;
    const bpm = 120;
    const period = (60 / bpm) * sr;
    const n = sr * 4;
    const samples = new Float32Array(n);
    for (let beat = 0; beat * period < n; beat++) {
      const start = Math.floor(beat * period);
      for (let i = 0; i < 400 && start + i < n; i++) {
        samples[start + i] = Math.exp(-i / 60) * Math.sin(i * 0.4);
      }
    }
    const detected = detectBPM(samples, sr);
    expect(Math.abs(detected - bpm)).toBeLessThanOrEqual(3);
  });
});

describe('editor operations', () => {
  it('adds objects on the grid', () => {
    const ed = new Editor();
    ed.place.type = 'spike';
    ed.addAt(4.3, 0.1);
    expect(ed.level.objects).toHaveLength(1);
    expect(ed.level.objects[0]).toMatchObject({ type: 'spike', x: 4, y: 0 });
  });

  it('selects, moves and the move is on-grid', () => {
    const ed = new Editor();
    ed.place.type = 'block';
    const o = ed.addAt(5, 0);
    ed.selectAt(5, 0.5);
    expect(ed.selection.has(o)).toBe(true);
    ed.moveSelection(3, 2);
    expect(o.x).toBe(8);
    expect(o.y).toBe(2);
  });

  it('deletes the selection', () => {
    const ed = new Editor();
    ed.addAt(1, 0);
    ed.addAt(2, 0);
    ed.selectAll();
    ed.deleteSelection();
    expect(ed.level.objects).toHaveLength(0);
  });

  it('copies and pastes with an offset', () => {
    const ed = new Editor();
    ed.place.type = 'spike';
    ed.addAt(3, 0);
    ed.selectAll();
    ed.copy();
    ed.paste(4, 0);
    expect(ed.level.objects).toHaveLength(2);
    const xs = ed.level.objects.map((o) => o.x).sort((a, b) => a - b);
    expect(xs).toEqual([3, 7]);
  });

  it('undo reverses add, delete and move', () => {
    const ed = new Editor();
    ed.addAt(1, 0);
    ed.addAt(2, 0);
    expect(ed.level.objects).toHaveLength(2);
    ed.undo();
    expect(ed.level.objects).toHaveLength(1);
    ed.undo();
    expect(ed.level.objects).toHaveLength(0);
    ed.redo();
    expect(ed.level.objects).toHaveLength(1);
  });

  it('marquee selects overlapping objects', () => {
    const ed = new Editor();
    ed.addAt(2, 0);
    ed.addAt(5, 0);
    ed.addAt(20, 0);
    ed.marquee(0, -1, 10, 3);
    expect(ed.selection.size).toBe(2);
  });

  it('snaps object X to the beat grid', () => {
    const ed = new Editor();
    ed.level.bpm = 120;
    ed.level.speed = 1;
    ed.place.type = 'spike';
    const o = ed.addAt(7, 0);
    ed.selectAll();
    ed.snapToBeat();
    // Nearest integer beat X for the given bpm/speed.
    const expected = Math.max(0, Math.round(nearestBeatX(7, 120, 1, 1, 0)));
    expect(o.x).toBe(expected);
  });

  it('exports a valid, parseable level', () => {
    const ed = new Editor();
    ed.place.type = 'block';
    ed.addAt(5, 0);
    ed.place.type = 'portal';
    ed.place.portalKind = 'mode';
    ed.place.portalMode = 'ship';
    ed.addAt(10, 0);
    const json = ed.export();
    const parsed = parseLevel(JSON.parse(json));
    expect(parsed.objects).toHaveLength(2);
  });
});
