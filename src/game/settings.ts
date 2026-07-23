/**
 * User settings (accessibility + audio), persisted to localStorage. Kept small
 * and guarded so the game runs even when storage is unavailable.
 */

const KEY = 'rf.settings.v1';

export interface Settings {
  paletteId: string;
  /** Disable screen shake and flashes (photosensitivity / motion comfort). */
  reduceMotion: boolean;
  /** Show collision hitboxes by default. */
  showHitboxes: boolean;
  /** Practice slow-motion factor (1 = normal, 0.5 = half speed). */
  slowFactor: number;
  /** Audio output latency in seconds (from calibration). */
  latencyOffset: number;
  volume: number;
  muted: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  paletteId: 'neon',
  reduceMotion: false,
  showHitboxes: false,
  slowFactor: 0.5,
  latencyOffset: 0,
  volume: 0.6,
  muted: false,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
