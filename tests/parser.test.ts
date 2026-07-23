import { describe, it, expect } from 'vitest';
import { parseLevel, LevelParseError, computeFinishX, serializeLevel } from '../src/game/level';

const minimal = {
  version: 1,
  name: 'X',
  objects: [{ type: 'block', x: 5, y: 0 }],
};

describe('level parser', () => {
  it('parses a minimal level and fills defaults', () => {
    const lvl = parseLevel(minimal);
    expect(lvl.name).toBe('X');
    expect(lvl.bpm).toBe(120);
    expect(lvl.speed).toBe(1);
    expect(lvl.startMode).toBe('cube');
    expect(lvl.audio).toBe('synth:chiptune-a');
    const block = lvl.objects[0];
    expect(block.type).toBe('block');
    if (block.type === 'block') {
      expect(block.w).toBe(1);
      expect(block.h).toBe(1);
    }
  });

  it('computes finishX from right-most object when omitted', () => {
    const lvl = parseLevel(minimal);
    expect(lvl.finishX).toBe(computeFinishX(lvl.objects));
    expect(lvl.finishX).toBeGreaterThan(5);
  });

  it('parses all object types', () => {
    const lvl = parseLevel({
      version: 1,
      name: 'all',
      objects: [
        { type: 'spike', x: 1, y: 0, dir: 2 },
        { type: 'portal', x: 2, y: 0, kind: 'mode', value: 'ship' },
        { type: 'portal', x: 3, y: 0, kind: 'gravity', value: 'flipped' },
        { type: 'portal', x: 4, y: 0, kind: 'speed', value: 1.6 },
        { type: 'pad', x: 5, y: 0, power: 'yellow' },
        { type: 'orb', x: 6, y: 0, power: 'pink' },
        { type: 'platform', x: 7, y: 2, path: [[7, 2], [7, 5]], period: 2 },
      ],
    });
    expect(lvl.objects).toHaveLength(7);
  });

  it('rejects unknown version', () => {
    expect(() => parseLevel({ version: 2, name: 'x', objects: [] })).toThrow(LevelParseError);
  });

  it('rejects missing name', () => {
    expect(() => parseLevel({ version: 1, objects: [] })).toThrow(LevelParseError);
  });

  it('rejects unknown object type', () => {
    expect(() =>
      parseLevel({ version: 1, name: 'x', objects: [{ type: 'banana', x: 0, y: 0 }] }),
    ).toThrow(/unknown object type/);
  });

  it('rejects non-finite coordinates', () => {
    expect(() =>
      parseLevel({ version: 1, name: 'x', objects: [{ type: 'block', x: 'oops', y: 0 }] }),
    ).toThrow(LevelParseError);
  });

  it('rejects invalid portal value', () => {
    expect(() =>
      parseLevel({
        version: 1,
        name: 'x',
        objects: [{ type: 'portal', x: 0, y: 0, kind: 'mode', value: 'dragon' }],
      }),
    ).toThrow(LevelParseError);
  });

  it('rejects invalid speed portal value', () => {
    expect(() =>
      parseLevel({
        version: 1,
        name: 'x',
        objects: [{ type: 'portal', x: 0, y: 0, kind: 'speed', value: -3 }],
      }),
    ).toThrow(LevelParseError);
  });

  it('round-trips through serialize/parse', () => {
    const lvl = parseLevel(minimal);
    const again = parseLevel(JSON.parse(serializeLevel(lvl)));
    expect(again).toEqual(lvl);
  });
});
