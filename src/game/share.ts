/**
 * Level sharing: encode a level to a compact, URL-safe code and back. The code
 * is unicode-safe base64 of the level JSON, so it survives copy/paste and URL
 * hashes. Decoding runs through the validating parser, so a corrupt code fails
 * cleanly instead of loading a broken level.
 */

import { parseLevel, serializeLevel, type LevelData } from './level';

function toBase64Url(s: string): string {
  // Unicode-safe: percent-encode first so btoa only sees latin1.
  const b64 = btoa(unescape(encodeURIComponent(s)));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  return decodeURIComponent(escape(atob(b64 + pad)));
}

/** Encode a level to a share code (validates the level first). */
export function encodeLevel(level: LevelData): string {
  return toBase64Url(serializeLevel(parseLevel(level)));
}

/** Decode a share code to a validated level. Throws on invalid input. */
export function decodeLevel(code: string): LevelData {
  return parseLevel(JSON.parse(fromBase64Url(code.trim())));
}

/** A full shareable URL (uses the location hash). */
export function shareURL(level: LevelData, origin = location.origin + location.pathname): string {
  return `${origin}#lvl=${encodeLevel(level)}`;
}

/** Extract a level from a URL hash like `#lvl=...`, or null if none/invalid. */
export function levelFromHash(hash: string): LevelData | null {
  const m = /[#&]lvl=([^&]+)/.exec(hash);
  if (!m) return null;
  try {
    return decodeLevel(m[1]);
  } catch {
    return null;
  }
}
