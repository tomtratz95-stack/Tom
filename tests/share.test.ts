import { describe, it, expect } from 'vitest';
import { encodeLevel, decodeLevel, shareURL, levelFromHash } from '../src/game/share';
import { parseLevel, type LevelData } from '../src/game/level';

const level: LevelData = parseLevel({
  version: 1,
  name: 'Sharing Tëst ✦',
  bpm: 140,
  speed: 1.2,
  startMode: 'ship',
  objects: [
    { type: 'block', x: 5, y: 0, w: 2, h: 1 },
    { type: 'spike', x: 9, y: 0 },
    { type: 'portal', x: 12, y: 0, kind: 'gravity', value: 'flipped' },
  ],
});

describe('level sharing', () => {
  it('round-trips a level through a share code (unicode-safe)', () => {
    const code = encodeLevel(level);
    const back = decodeLevel(code);
    expect(back.name).toBe(level.name);
    expect(back.objects).toEqual(level.objects);
    expect(back.startMode).toBe('ship');
  });

  it('produces a URL-safe code (no +, /, =)', () => {
    const code = encodeLevel(level);
    expect(code).not.toMatch(/[+/=]/);
  });

  it('builds and parses a share URL', () => {
    const url = shareURL(level, 'https://example.com/game');
    expect(url).toContain('#lvl=');
    const parsed = levelFromHash(url.slice(url.indexOf('#')));
    expect(parsed?.name).toBe(level.name);
  });

  it('returns null for a hash without a level', () => {
    expect(levelFromHash('#foo=bar')).toBeNull();
    expect(levelFromHash('')).toBeNull();
  });

  it('returns null for a corrupt code instead of throwing', () => {
    expect(levelFromHash('#lvl=not-valid-base64!!')).toBeNull();
  });

  it('rejects a decoded but invalid level', () => {
    // Valid base64url of JSON that fails level validation.
    const bad = encodeURIComponent('x');
    void bad;
    expect(() => decodeLevel(btoaUrl('{"version":2}'))).toThrow();
  });
});

function btoaUrl(s: string): string {
  return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
