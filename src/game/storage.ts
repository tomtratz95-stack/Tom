/**
 * localStorage-backed persistence: custom levels, per-level progress/stats and
 * user settings. All access is guarded so the game still runs where storage is
 * unavailable (private mode, tests).
 */

import { parseLevel, type LevelData } from './level';

const LEVELS_KEY = 'rf.levels.v1';

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — ignore */
  }
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'level'
  );
}

export interface StoredLevel {
  id: string;
  name: string;
  data: LevelData;
  updated: number;
}

export function listCustomLevels(): StoredLevel[] {
  const map = readJSON<Record<string, StoredLevel>>(LEVELS_KEY, {});
  return Object.values(map).sort((a, b) => b.updated - a.updated);
}

export function saveCustomLevel(name: string, data: LevelData): StoredLevel {
  const map = readJSON<Record<string, StoredLevel>>(LEVELS_KEY, {});
  const id = slugify(name);
  const entry: StoredLevel = { id, name, data: parseLevel(data), updated: Date.now() };
  map[id] = entry;
  writeJSON(LEVELS_KEY, map);
  return entry;
}

export function getCustomLevel(id: string): LevelData | undefined {
  const map = readJSON<Record<string, StoredLevel>>(LEVELS_KEY, {});
  return map[id]?.data;
}

export function deleteCustomLevel(id: string): void {
  const map = readJSON<Record<string, StoredLevel>>(LEVELS_KEY, {});
  delete map[id];
  writeJSON(LEVELS_KEY, map);
}
