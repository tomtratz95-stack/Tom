/**
 * localStorage-backed persistence: custom levels, per-level progress/stats and
 * user settings. All access is guarded so the game still runs where storage is
 * unavailable (private mode, tests).
 */

import { parseLevel, type LevelData } from './level';
import type { Heatmap } from './adaptive';
import { isBetterReplay, type Replay } from './replay';

const LEVELS_KEY = 'rf.levels.v1';
const HEAT_KEY = 'rf.heat.v1';
const REPLAY_KEY = 'rf.replay.v1';
const PROGRESS_KEY = 'rf.progress.v1';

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

// --- death heatmap -------------------------------------------------------

export function getHeatmap(levelId: string): Heatmap {
  const all = readJSON<Record<string, Heatmap>>(HEAT_KEY, {});
  return all[levelId] ?? {};
}

export function recordDeath(levelId: string, x: number): void {
  const all = readJSON<Record<string, Heatmap>>(HEAT_KEY, {});
  const heat = all[levelId] ?? {};
  const bucket = Math.max(0, Math.floor(x));
  heat[bucket] = (heat[bucket] ?? 0) + 1;
  all[levelId] = heat;
  writeJSON(HEAT_KEY, all);
}

export function clearHeatmap(levelId: string): void {
  const all = readJSON<Record<string, Heatmap>>(HEAT_KEY, {});
  delete all[levelId];
  writeJSON(HEAT_KEY, all);
}

// --- best-run replays ----------------------------------------------------

export function getReplay(levelId: string): Replay | undefined {
  const all = readJSON<Record<string, Replay>>(REPLAY_KEY, {});
  return all[levelId];
}

/** Store `replay` only if it beats the existing best. Returns true if stored. */
export function saveReplayIfBetter(levelId: string, replay: Replay): boolean {
  const all = readJSON<Record<string, Replay>>(REPLAY_KEY, {});
  if (!isBetterReplay(replay, all[levelId])) return false;
  all[levelId] = replay;
  writeJSON(REPLAY_KEY, all);
  return true;
}

// --- progress ------------------------------------------------------------

export interface Progress {
  completed: boolean;
  bestPercent: number;
  attempts: number;
}

export function getProgress(levelId: string): Progress {
  const all = readJSON<Record<string, Progress>>(PROGRESS_KEY, {});
  return all[levelId] ?? { completed: false, bestPercent: 0, attempts: 0 };
}

export function updateProgress(levelId: string, patch: Partial<Progress>): Progress {
  const all = readJSON<Record<string, Progress>>(PROGRESS_KEY, {});
  const cur = all[levelId] ?? { completed: false, bestPercent: 0, attempts: 0 };
  const next: Progress = {
    completed: cur.completed || !!patch.completed,
    bestPercent: Math.max(cur.bestPercent, patch.bestPercent ?? 0),
    attempts: patch.attempts ?? cur.attempts,
  };
  all[levelId] = next;
  writeJSON(PROGRESS_KEY, all);
  return next;
}
