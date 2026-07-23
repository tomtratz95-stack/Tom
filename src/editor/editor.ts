/**
 * Editor domain logic — deliberately DOM-free so it can be unit-tested. The
 * controller (editorController.ts) drives this from mouse/keyboard/canvas.
 *
 * Selection is tracked by object identity. Undo/redo snapshots the whole object
 * list (see History); after an undo the object identities change, so selection
 * is cleared on undo/redo.
 */

import {
  computeFinishX,
  parseLevel,
  serializeLevel,
  type GameModeId,
  type LevelData,
  type LevelObject,
  type LevelObjectType,
} from '../game/level';
import { History } from './history';
import { snapX, snapY } from './grid';
import { nearestBeatX } from './beatmap';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Axis-aligned world bounds of an object (base-referenced, for hit-testing). */
export function objectBounds(o: LevelObject): Bounds {
  switch (o.type) {
    case 'block':
    case 'platform': {
      const w = o.w ?? 1;
      const h = o.h ?? 1;
      return { minX: o.x - w / 2, minY: o.y, maxX: o.x + w / 2, maxY: o.y + h };
    }
    case 'portal':
      return { minX: o.x - 0.5, minY: o.y, maxX: o.x + 0.5, maxY: o.y + 2 };
    default:
      return { minX: o.x - 0.5, minY: o.y, maxX: o.x + 0.5, maxY: o.y + 1 };
  }
}

function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

export interface PlaceSpec {
  type: LevelObjectType;
  w: number;
  h: number;
  portalKind: 'mode' | 'gravity' | 'speed';
  portalMode: GameModeId;
  padPower: 'yellow' | 'pink' | 'blue' | 'red';
  orbPower: 'yellow' | 'pink' | 'blue' | 'red' | 'green';
}

export const DEFAULT_PLACE: PlaceSpec = {
  type: 'block',
  w: 1,
  h: 1,
  portalKind: 'mode',
  portalMode: 'ship',
  padPower: 'yellow',
  orbPower: 'yellow',
};

const cloneObjects = (objs: LevelObject[]): LevelObject[] =>
  objs.map((o) => ({ ...o, ...('path' in o && o.path ? { path: o.path.map((p) => [...p] as [number, number]) } : {}) }));

export class Editor {
  level: LevelData;
  place: PlaceSpec = { ...DEFAULT_PLACE };
  readonly selection = new Set<LevelObject>();
  clipboard: LevelObject[] = [];
  beatDivision = 1;
  private history = new History<LevelObject[]>(cloneObjects);

  constructor(level?: LevelData) {
    this.level =
      level ??
      parseLevel({ version: 1, name: 'Untitled', bpm: 128, speed: 1, startMode: 'cube', objects: [] });
  }

  private snapshot(): void {
    this.history.push(this.level.objects);
  }

  /** Record a single undo checkpoint for an interactive change (e.g. a drag). */
  pushHistory(): void {
    this.snapshot();
  }

  // --- object creation ---------------------------------------------------

  makeObject(x: number, y: number): LevelObject {
    const sx = snapX(x);
    const sy = snapY(y);
    const p = this.place;
    switch (p.type) {
      case 'block':
        return { type: 'block', x: sx, y: sy, w: p.w, h: p.h };
      case 'platform':
        return { type: 'platform', x: sx, y: sy, w: p.w, h: p.h, path: [[sx, sy], [sx, sy + 3]], period: 2 };
      case 'spike':
        return { type: 'spike', x: sx, y: sy };
      case 'portal': {
        const value =
          p.portalKind === 'mode' ? p.portalMode : p.portalKind === 'gravity' ? 'flipped' : 1.3;
        return { type: 'portal', x: sx, y: sy, kind: p.portalKind, value };
      }
      case 'pad':
        return { type: 'pad', x: sx, y: sy, power: p.padPower };
      case 'orb':
        return { type: 'orb', x: sx, y: sy, power: p.orbPower };
    }
  }

  addAt(x: number, y: number): LevelObject {
    this.snapshot();
    const obj = this.makeObject(x, y);
    this.level.objects.push(obj);
    return obj;
  }

  // --- selection ---------------------------------------------------------

  hitTest(wx: number, wy: number): LevelObject | null {
    // Topmost = last drawn = last in array.
    for (let i = this.level.objects.length - 1; i >= 0; i--) {
      const o = this.level.objects[i];
      const b = objectBounds(o);
      if (wx >= b.minX && wx <= b.maxX && wy >= b.minY && wy <= b.maxY) return o;
    }
    return null;
  }

  selectAt(wx: number, wy: number, additive = false): LevelObject | null {
    const hit = this.hitTest(wx, wy);
    if (!additive) this.selection.clear();
    if (hit) {
      if (additive && this.selection.has(hit)) this.selection.delete(hit);
      else this.selection.add(hit);
    }
    return hit;
  }

  marquee(x0: number, y0: number, x1: number, y1: number, additive = false): void {
    const rect: Bounds = {
      minX: Math.min(x0, x1),
      minY: Math.min(y0, y1),
      maxX: Math.max(x0, x1),
      maxY: Math.max(y0, y1),
    };
    if (!additive) this.selection.clear();
    for (const o of this.level.objects) {
      if (boundsIntersect(objectBounds(o), rect)) this.selection.add(o);
    }
  }

  selectAll(): void {
    this.selection.clear();
    for (const o of this.level.objects) this.selection.add(o);
  }

  clearSelection(): void {
    this.selection.clear();
  }

  // --- mutations ---------------------------------------------------------

  moveSelection(dx: number, dy: number): void {
    if (this.selection.size === 0 || (dx === 0 && dy === 0)) return;
    this.snapshot();
    for (const o of this.selection) {
      o.x = snapX(o.x + dx);
      o.y = snapY(o.y + dy);
      if (o.type === 'platform') o.path = o.path.map((p) => [p[0] + dx, p[1] + dy] as [number, number]);
    }
  }

  deleteSelection(): void {
    if (this.selection.size === 0) return;
    this.snapshot();
    this.level.objects = this.level.objects.filter((o) => !this.selection.has(o));
    this.selection.clear();
  }

  copy(): void {
    this.clipboard = cloneObjects([...this.selection]);
  }

  /** Paste the clipboard offset by (dx,dy) cells and select the new copies. */
  paste(dx = 2, dy = 0): void {
    if (this.clipboard.length === 0) return;
    this.snapshot();
    this.selection.clear();
    for (const src of this.clipboard) {
      const copy = cloneObjects([src])[0];
      copy.x = snapX(copy.x + dx);
      copy.y = snapY(copy.y + dy);
      if (copy.type === 'platform') copy.path = copy.path.map((p) => [p[0] + dx, p[1] + dy] as [number, number]);
      this.level.objects.push(copy);
      this.selection.add(copy);
    }
  }

  /** Snap selected (or all) object Xs to the beat grid. */
  snapToBeat(all = false): void {
    const targets = all || this.selection.size === 0 ? this.level.objects : [...this.selection];
    if (targets.length === 0) return;
    this.snapshot();
    for (const o of targets) {
      const nx = nearestBeatX(o.x, this.level.bpm, this.level.speed, this.beatDivision, this.level.beatOffset ?? 0);
      const snapped = Math.max(0, Math.round(nx));
      if (o.type === 'platform') {
        const shift = snapped - o.x;
        o.path = o.path.map((p) => [p[0] + shift, p[1]] as [number, number]);
      }
      o.x = snapped;
    }
  }

  setBpm(bpm: number): void {
    if (bpm > 0) this.level.bpm = bpm;
  }

  // --- history -----------------------------------------------------------

  undo(): void {
    const restored = this.history.undo(this.level.objects);
    if (restored) {
      this.level.objects = restored;
      this.selection.clear();
    }
  }

  redo(): void {
    const restored = this.history.redo(this.level.objects);
    if (restored) {
      this.level.objects = restored;
      this.selection.clear();
    }
  }

  get canUndo(): boolean {
    return this.history.canUndo;
  }
  get canRedo(): boolean {
    return this.history.canRedo;
  }

  // --- serialization -----------------------------------------------------

  /** Validated JSON export (throws LevelParseError on an invalid level). */
  export(): string {
    this.level.finishX = computeFinishX(this.level.objects);
    return serializeLevel(parseLevel(this.level));
  }
}
