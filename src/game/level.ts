/**
 * Data-driven level format (version 1) plus a strict parser/validator.
 *
 * Levels are pure data — there are no hard-coded levels in engine code. The
 * parser accepts unknown-but-well-typed input (e.g. from a share code or the
 * editor) and rejects malformed objects with clear errors, so a broken level
 * can never crash the simulation.
 *
 * Coordinate system: 1 unit = 1 grid cell. World X increases to the right
 * (the direction the player auto-runs). World Y increases UP; the ground
 * plane is Y = 0. An object's (x, y) is the CENTER of its base cell.
 */

export type GameModeId = 'cube' | 'ship' | 'ball' | 'ufo' | 'wave';
export type OrbPower = 'yellow' | 'pink' | 'blue' | 'red' | 'green';
export type PadPower = 'yellow' | 'pink' | 'blue' | 'red';
export type PortalKind = 'mode' | 'gravity' | 'speed';

export const GAME_MODES: readonly GameModeId[] = ['cube', 'ship', 'ball', 'ufo', 'wave'];
export const SPEED_VALUES: readonly number[] = [0.5, 1, 1.3, 1.6, 1.9];

export interface BaseObject {
  /** Grid X of the object's center. */
  x: number;
  /** Grid Y of the object's base (ground-referenced). */
  y: number;
}

export interface BlockObject extends BaseObject {
  type: 'block';
  /** Width in cells (default 1). */
  w?: number;
  /** Height in cells (default 1). */
  h?: number;
}

export interface SpikeObject extends BaseObject {
  type: 'spike';
  /** Rotation in quarter turns (0 = pointing up). */
  dir?: 0 | 1 | 2 | 3;
}

export interface PortalObject extends BaseObject {
  type: 'portal';
  kind: PortalKind;
  /** mode -> GameModeId, gravity -> 'normal'|'flipped', speed -> number */
  value: GameModeId | 'normal' | 'flipped' | number;
}

export interface PadObject extends BaseObject {
  type: 'pad';
  power: PadPower;
}

export interface OrbObject extends BaseObject {
  type: 'orb';
  power: OrbPower;
}

export interface PlatformObject extends BaseObject {
  type: 'platform';
  w?: number;
  h?: number;
  /** Waypoints in grid coords; the platform ping-pongs across them. */
  path: [number, number][];
  /** Seconds for one full traversal of the path. */
  period: number;
}

export type LevelObject =
  | BlockObject
  | SpikeObject
  | PortalObject
  | PadObject
  | OrbObject
  | PlatformObject;

export type LevelObjectType = LevelObject['type'];

export interface LevelData {
  version: 1;
  name: string;
  author?: string;
  /** Beats per minute of the track (used for auto-beatmapping in M3). */
  bpm: number;
  /** Audio source id: "synth:<name>" for the built-in synth, or a URL. */
  audio: string;
  /** Base speed multiplier. */
  speed: number;
  startMode: GameModeId;
  /** Time offset (seconds) of the first beat relative to audio start. */
  beatOffset?: number;
  /** X position (grid) where reaching it counts as a win. Auto if omitted. */
  finishX?: number;
  objects: LevelObject[];
}

export class LevelParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LevelParseError';
  }
}

// --- validation helpers -------------------------------------------------

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function num(obj: Record<string, unknown>, key: string, ctx: string): number {
  const v = obj[key];
  if (!isFiniteNumber(v)) throw new LevelParseError(`${ctx}: "${key}" must be a finite number`);
  return v;
}

function optNum(obj: Record<string, unknown>, key: string, def: number, ctx: string): number {
  if (obj[key] === undefined) return def;
  const v = obj[key];
  if (!isFiniteNumber(v)) throw new LevelParseError(`${ctx}: "${key}" must be a finite number`);
  return v;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  ctx: string,
  key: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new LevelParseError(`${ctx}: "${key}" must be one of ${allowed.join(', ')}`);
  }
  return value as T;
}

function parseObject(raw: unknown, i: number): LevelObject {
  if (typeof raw !== 'object' || raw === null) {
    throw new LevelParseError(`objects[${i}] must be an object`);
  }
  const o = raw as Record<string, unknown>;
  const ctx = `objects[${i}]`;
  const type = o.type;
  const x = num(o, 'x', ctx);
  const y = num(o, 'y', ctx);

  switch (type) {
    case 'block':
      return { type, x, y, w: optNum(o, 'w', 1, ctx), h: optNum(o, 'h', 1, ctx) };
    case 'spike': {
      const dir = optNum(o, 'dir', 0, ctx);
      if (![0, 1, 2, 3].includes(dir)) throw new LevelParseError(`${ctx}: "dir" must be 0..3`);
      return { type, x, y, dir: dir as 0 | 1 | 2 | 3 };
    }
    case 'portal': {
      const kind = oneOf<PortalKind>(o.kind, ['mode', 'gravity', 'speed'], ctx, 'kind');
      let value: PortalObject['value'];
      if (kind === 'mode') value = oneOf(o.value, GAME_MODES, ctx, 'value');
      else if (kind === 'gravity') value = oneOf<'normal' | 'flipped'>(o.value, ['normal', 'flipped'], ctx, 'value');
      else {
        if (!isFiniteNumber(o.value) || o.value <= 0) {
          throw new LevelParseError(`${ctx}: speed portal "value" must be a positive number`);
        }
        value = o.value;
      }
      return { type, x, y, kind, value };
    }
    case 'pad':
      return { type, x, y, power: oneOf(o.power, ['yellow', 'pink', 'blue', 'red'], ctx, 'power') };
    case 'orb':
      return {
        type,
        x,
        y,
        power: oneOf(o.power, ['yellow', 'pink', 'blue', 'red', 'green'], ctx, 'power'),
      };
    case 'platform': {
      if (!Array.isArray(o.path) || o.path.length < 1) {
        throw new LevelParseError(`${ctx}: platform "path" must be a non-empty array`);
      }
      const path = o.path.map((p, k) => {
        if (!Array.isArray(p) || p.length !== 2 || !isFiniteNumber(p[0]) || !isFiniteNumber(p[1])) {
          throw new LevelParseError(`${ctx}: path[${k}] must be [number, number]`);
        }
        return [p[0], p[1]] as [number, number];
      });
      return {
        type,
        x,
        y,
        w: optNum(o, 'w', 1, ctx),
        h: optNum(o, 'h', 1, ctx),
        path,
        period: optNum(o, 'period', 2, ctx),
      };
    }
    default:
      throw new LevelParseError(`${ctx}: unknown object type "${String(type)}"`);
  }
}

/** Parse & validate a raw JS object into a normalized LevelData. Throws LevelParseError. */
export function parseLevel(raw: unknown): LevelData {
  if (typeof raw !== 'object' || raw === null) {
    throw new LevelParseError('level must be an object');
  }
  const o = raw as Record<string, unknown>;

  if (o.version !== 1) throw new LevelParseError('unsupported level version (expected 1)');
  if (typeof o.name !== 'string' || o.name.length === 0) {
    throw new LevelParseError('level "name" must be a non-empty string');
  }
  if (!Array.isArray(o.objects)) throw new LevelParseError('level "objects" must be an array');

  const bpm = optNum(o, 'bpm', 120, 'level');
  if (bpm <= 0) throw new LevelParseError('level "bpm" must be positive');
  const speed = optNum(o, 'speed', 1, 'level');
  if (speed <= 0) throw new LevelParseError('level "speed" must be positive');

  const objects = o.objects.map((r, i) => parseObject(r, i));

  const level: LevelData = {
    version: 1,
    name: o.name,
    bpm,
    audio: typeof o.audio === 'string' ? o.audio : 'synth:chiptune-a',
    speed,
    startMode: oneOf<GameModeId>(o.startMode ?? 'cube', GAME_MODES, 'level', 'startMode'),
    beatOffset: optNum(o, 'beatOffset', 0, 'level'),
    objects,
  };
  if (typeof o.author === 'string') level.author = o.author;
  if (isFiniteNumber(o.finishX)) level.finishX = o.finishX;
  else level.finishX = computeFinishX(objects);

  return level;
}

/** Right-most object X plus a runout, used when finishX is not specified. */
export function computeFinishX(objects: LevelObject[]): number {
  let max = 0;
  for (const obj of objects) {
    const w = 'w' in obj && typeof obj.w === 'number' ? obj.w : 1;
    max = Math.max(max, obj.x + w / 2);
  }
  return max + 8;
}

/** Serialize a level back to a plain JSON string (stable key order). */
export function serializeLevel(level: LevelData): string {
  return JSON.stringify(level, null, 2);
}
