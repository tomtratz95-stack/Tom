/**
 * Built-in level registry. Levels are plain JSON (data-driven); this module
 * just imports the raw JSON and runs it through the validating parser so a
 * malformed built-in fails loudly at startup rather than mid-run.
 */

import { parseLevel, type LevelData } from '../../game/level';
import test01 from './test-01.json';
import neonFlight from './neon-flight.json';

export interface LevelEntry {
  id: string;
  data: LevelData;
}

const RAW: { id: string; raw: unknown }[] = [
  { id: 'test-01', raw: test01 },
  { id: 'neon-flight', raw: neonFlight },
];

export const BUILTIN_LEVELS: LevelEntry[] = RAW.map(({ id, raw }) => ({
  id,
  data: parseLevel(raw),
}));

export function getBuiltinLevel(id: string): LevelData | undefined {
  return BUILTIN_LEVELS.find((l) => l.id === id)?.data;
}
