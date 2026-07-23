/**
 * Editor UI: binds the DOM toolbar and canvas pointer/keyboard input to the
 * DOM-free {@link Editor} core, and renders the grid, objects, selection,
 * placement preview and a music waveform timeline.
 *
 * The timeline is a full-track overview: the whole song maps across its width
 * with beat gridlines, so obstacles can be placed exactly on the beat. A
 * viewport box shows the currently edited window; clicking/dragging scrubs.
 */

import { AudioEngine } from '../engine/audio';
import type { LevelData, LevelObjectType } from '../game/level';
import { Renderer, type RenderOptions } from '../ui/renderer';
import { Editor, objectBounds, type PlaceSpec } from './editor';
import { detectBPM, timeToX, beatX, xToTime } from './beatmap';
import { snapX, snapY } from './grid';
import { saveCustomLevel } from '../game/storage';
import { shareURL } from '../game/share';

const TIMELINE_H = 104;

type Tool = 'select' | 'place';

interface DragState {
  mode: 'move' | 'marquee' | 'timeline' | null;
  startWX: number;
  startWY: number;
  curWX: number;
  curWY: number;
  origins: Map<object, { x: number; y: number; path?: [number, number][] }>;
}

export interface EditorHooks {
  onTest: (level: LevelData) => void;
  onExit: () => void;
}

export class EditorController {
  readonly editor: Editor;
  active = false;
  private renderer: Renderer;
  private audio = new AudioEngine();
  private hooks: EditorHooks;
  private toolbar: HTMLDivElement;
  private tool: Tool = 'place';
  private cursorWX = 0;
  private cursorWY = 0;
  private peaks: Float32Array | null = null;
  private trackDuration = 0;
  private drag: DragState = { mode: null, startWX: 0, startWY: 0, curWX: 0, curWY: 0, origins: new Map() };

  constructor(renderer: Renderer, hooks: EditorHooks, initial?: LevelData) {
    this.renderer = renderer;
    this.hooks = hooks;
    this.editor = new Editor(initial);
    this.toolbar = document.createElement('div');
    this.toolbar.className = 'editor-toolbar hidden';
    document.body.appendChild(this.toolbar);
    this.buildToolbar();
  }

  async open(level?: LevelData): Promise<void> {
    if (level) this.editor.level = level;
    this.active = true;
    this.renderer.camera.camX = 0;
    this.toolbar.classList.remove('hidden');
    this.buildToolbar();
    await this.loadAudio();
  }

  close(): void {
    this.active = false;
    this.toolbar.classList.add('hidden');
    this.audio.stop();
  }

  private async loadAudio(): Promise<void> {
    try {
      await this.audio.ensureContext();
      await this.audio.loadTrack(this.editor.level.audio, this.editor.level.bpm);
      const td = this.audio.trackData;
      if (td) {
        this.trackDuration = td.duration;
        this.computePeaks(td.samples, td.sampleRate);
      }
    } catch {
      this.trackDuration = 0;
      this.peaks = null;
    }
  }

  private computePeaks(samples: Float32Array, _sr: number): void {
    const w = Math.max(200, Math.floor(this.renderer.camera.width));
    const peaks = new Float32Array(w);
    const per = Math.floor(samples.length / w) || 1;
    for (let i = 0; i < w; i++) {
      let m = 0;
      const start = i * per;
      for (let j = 0; j < per; j++) {
        const v = Math.abs(samples[start + j] || 0);
        if (v > m) m = v;
      }
      peaks[i] = m;
    }
    this.peaks = peaks;
  }

  // --- coordinate helpers ------------------------------------------------

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const cam = this.renderer.camera;
    return { x: cam.camX + sx / cam.cell, y: (cam.groundScreenY - sy) / cam.cell };
  }

  private inTimeline(sy: number): boolean {
    return sy >= this.renderer.camera.height - TIMELINE_H;
  }

  private totalWorldX(): number {
    const { speed, beatOffset } = this.editor.level;
    return Math.max(1, timeToX(this.trackDuration || 20, speed, beatOffset ?? 0));
  }

  // --- pointer handling --------------------------------------------------

  onPointerDown(sx: number, sy: number, e: { shiftKey: boolean }): void {
    if (!this.active) return;
    if (this.inTimeline(sy)) {
      this.drag.mode = 'timeline';
      this.scrubTimeline(sx);
      return;
    }
    const { x, y } = this.screenToWorld(sx, sy);
    if (this.tool === 'place') {
      this.editor.addAt(x, y);
      this.refreshToolbarState();
      return;
    }
    // select tool
    const hit = this.editor.hitTest(x, y);
    if (hit && this.editor.selection.has(hit) && !e.shiftKey) {
      this.beginMove(x, y);
    } else if (hit) {
      this.editor.selectAt(x, y, e.shiftKey);
      this.beginMove(x, y);
    } else {
      if (!e.shiftKey) this.editor.clearSelection();
      this.drag.mode = 'marquee';
      this.drag.startWX = x;
      this.drag.startWY = y;
      this.drag.curWX = x;
      this.drag.curWY = y;
    }
  }

  private beginMove(x: number, y: number): void {
    this.drag.mode = 'move';
    this.drag.startWX = x;
    this.drag.startWY = y;
    this.drag.origins = new Map();
    for (const o of this.editor.selection) {
      this.drag.origins.set(o, { x: o.x, y: o.y, path: 'path' in o ? o.path.map((p) => [...p] as [number, number]) : undefined });
    }
    // Snapshot once for the whole drag.
    this.editor.pushHistory();
  }

  onPointerMove(sx: number, sy: number): void {
    if (!this.active || !this.drag.mode) {
      const { x, y } = this.screenToWorld(sx, sy);
      this.cursorWX = x;
      this.cursorWY = y;
      return;
    }
    if (this.drag.mode === 'timeline') {
      this.scrubTimeline(sx);
      return;
    }
    const { x, y } = this.screenToWorld(sx, sy);
    this.drag.curWX = x;
    this.drag.curWY = y;
    this.cursorWX = x;
    this.cursorWY = y;
    if (this.drag.mode === 'move') {
      const rawdx = Math.round(x - this.drag.startWX);
      const rawdy = Math.round(y - this.drag.startWY);
      for (const [o, orig] of this.drag.origins) {
        const obj = o as { x: number; y: number; type: string; path?: [number, number][] };
        obj.x = snapX(orig.x + rawdx);
        obj.y = snapY(orig.y + rawdy);
        if (obj.type === 'platform' && orig.path) obj.path = orig.path.map((p) => [p[0] + rawdx, p[1] + rawdy] as [number, number]);
      }
    }
  }

  onPointerUp(): void {
    if (this.drag.mode === 'marquee') {
      this.editor.marquee(this.drag.startWX, this.drag.startWY, this.drag.curWX, this.drag.curWY, false);
      this.refreshToolbarState();
    }
    this.drag.mode = null;
    this.drag.origins.clear();
    this.refreshToolbarState();
  }

  onWheel(deltaY: number): void {
    if (!this.active) return;
    this.renderer.camera.camX = Math.max(0, this.renderer.camera.camX + deltaY * 0.03);
  }

  private scrubTimeline(sx: number): void {
    const cam = this.renderer.camera;
    const frac = Math.max(0, Math.min(1, sx / cam.width));
    const centerX = frac * this.totalWorldX();
    cam.camX = Math.max(0, centerX - (cam.width * cam.anchorFrac) / cam.cell);
  }

  onKey(code: string, mods: { ctrl: boolean; shift: boolean }): void {
    if (!this.active) return;
    if (mods.ctrl) {
      switch (code) {
        case 'KeyZ':
          mods.shift ? this.editor.redo() : this.editor.undo();
          break;
        case 'KeyY':
          this.editor.redo();
          break;
        case 'KeyC':
          this.editor.copy();
          return;
        case 'KeyV':
          this.editor.paste(2, 0);
          break;
        case 'KeyA':
          this.editor.selectAll();
          break;
        default:
          return;
      }
      this.refreshToolbarState();
      return;
    }
    switch (code) {
      case 'Delete':
      case 'Backspace':
        this.editor.deleteSelection();
        this.refreshToolbarState();
        break;
      case 'ArrowLeft':
        this.editor.moveSelection(-1, 0);
        break;
      case 'ArrowRight':
        this.editor.moveSelection(1, 0);
        break;
      case 'ArrowUp':
        this.editor.moveSelection(0, 1);
        break;
      case 'ArrowDown':
        this.editor.moveSelection(0, -1);
        break;
    }
  }

  // --- rendering ---------------------------------------------------------

  render(options: RenderOptions): void {
    const r = this.renderer;
    const ctx = r.context;
    r.clearBackground();
    r.drawGrid();
    r.drawGround();
    r.drawObjects(this.editor.level, options, 0);

    // Selection outlines.
    const cam = r.camera;
    ctx.save();
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2;
    for (const o of this.editor.selection) {
      const b = objectBounds(o);
      const x = cam.worldToScreenX(b.minX);
      const yTop = cam.worldToScreenY(b.maxY);
      ctx.strokeRect(x, yTop, (b.maxX - b.minX) * cam.cell, (b.maxY - b.minY) * cam.cell);
    }
    ctx.restore();

    // Placement preview.
    if (this.tool === 'place') {
      const preview = this.editor.makeObject(this.cursorWX, this.cursorWY);
      const b = objectBounds(preview);
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#5ef0ff';
      ctx.fillRect(cam.worldToScreenX(b.minX), cam.worldToScreenY(b.maxY), (b.maxX - b.minX) * cam.cell, (b.maxY - b.minY) * cam.cell);
      ctx.restore();
    }

    // Marquee.
    if (this.drag.mode === 'marquee') {
      const x0 = cam.worldToScreenX(Math.min(this.drag.startWX, this.drag.curWX));
      const x1 = cam.worldToScreenX(Math.max(this.drag.startWX, this.drag.curWX));
      const y0 = cam.worldToScreenY(Math.max(this.drag.startWY, this.drag.curWY));
      const y1 = cam.worldToScreenY(Math.min(this.drag.startWY, this.drag.curWY));
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.fillStyle = 'rgba(120,180,255,0.15)';
      ctx.setLineDash([5, 4]);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
    }

    this.drawTimeline();
  }

  private drawTimeline(): void {
    const r = this.renderer;
    const ctx = r.context;
    const cam = r.camera;
    const top = cam.height - TIMELINE_H;
    const mid = top + TIMELINE_H / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(6,8,20,0.94)';
    ctx.fillRect(0, top, cam.width, TIMELINE_H);
    ctx.strokeStyle = 'rgba(120,140,255,0.4)';
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(cam.width, top);
    ctx.stroke();

    const totalX = this.totalWorldX();

    // Beat gridlines across the whole track.
    const { bpm, speed, beatOffset } = this.editor.level;
    const beatSpacingX = beatX(1, bpm, speed) - beatX(0, bpm, speed);
    const pxPerWorld = cam.width / totalX;
    const beatPx = beatSpacingX * pxPerWorld;
    const step = beatPx < 6 ? 4 : 1; // thin out when dense
    ctx.strokeStyle = 'rgba(120,140,255,0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; ; i += step) {
      const wx = beatX(i, bpm, speed, beatOffset ?? 0);
      if (wx > totalX) break;
      const px = wx * pxPerWorld;
      ctx.globalAlpha = i % (4 * step) === 0 ? 0.5 : 0.2;
      ctx.beginPath();
      ctx.moveTo(px, top + 4);
      ctx.lineTo(px, cam.height - 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Waveform.
    if (this.peaks) {
      ctx.strokeStyle = '#5ef0ff';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      const n = this.peaks.length;
      for (let px = 0; px < cam.width; px++) {
        const p = this.peaks[Math.floor((px / cam.width) * n)] || 0;
        const h = p * (TIMELINE_H / 2 - 8);
        ctx.moveTo(px, mid - h);
        ctx.lineTo(px, mid + h);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Object markers.
    ctx.fillStyle = '#ff5c8a';
    for (const o of this.editor.level.objects) {
      const px = o.x * pxPerWorld;
      ctx.fillRect(px - 1, top + 4, 2, 8);
    }

    // Current viewport box.
    const viewLeftX = cam.camX;
    const viewRightX = cam.camX + cam.width / cam.cell;
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2;
    ctx.strokeRect(viewLeftX * pxPerWorld, top + 2, (viewRightX - viewLeftX) * pxPerWorld, TIMELINE_H - 4);
    ctx.restore();
  }

  // --- toolbar -----------------------------------------------------------

  private buildToolbar(): void {
    const tb = this.toolbar;
    tb.innerHTML = '';
    const group = (label: string) => {
      const g = document.createElement('div');
      g.className = 'tb-group';
      if (label) {
        const l = document.createElement('span');
        l.className = 'tb-label';
        l.textContent = label;
        g.appendChild(l);
      }
      tb.appendChild(g);
      return g;
    };
    const btn = (parent: HTMLElement, label: string, onClick: () => void, active = false) => {
      const b = document.createElement('button');
      b.className = 'tb-btn' + (active ? ' active' : '');
      b.textContent = label;
      b.onclick = onClick;
      parent.appendChild(b);
      return b;
    };

    const tools = group('Tool');
    btn(tools, 'Select', () => this.setTool('select'), this.tool === 'select');
    btn(tools, 'Place', () => this.setTool('place'), this.tool === 'place');

    const types = group('Object');
    const typeList: LevelObjectType[] = ['block', 'spike', 'platform', 'portal', 'pad', 'orb'];
    for (const t of typeList) btn(types, t, () => this.setPlaceType(t), this.tool === 'place' && this.editor.place.type === t);

    // Contextual params for the current place type.
    const params = group('Params');
    this.buildParams(params, btn);

    const music = group('Music');
    const bpmInput = document.createElement('input');
    bpmInput.type = 'number';
    bpmInput.className = 'tb-input';
    bpmInput.value = String(this.editor.level.bpm);
    bpmInput.onchange = () => this.editor.setBpm(Number(bpmInput.value));
    const bpmLabel = document.createElement('span');
    bpmLabel.className = 'tb-mini';
    bpmLabel.textContent = 'BPM';
    music.appendChild(bpmLabel);
    music.appendChild(bpmInput);
    btn(music, 'Detect', () => {
      const td = this.audio.trackData;
      if (td) {
        const b = detectBPM(td.samples, td.sampleRate);
        this.editor.setBpm(b);
        bpmInput.value = String(b);
      }
    });
    btn(music, 'Snap→Beat', () => this.editor.snapToBeat(false));

    const edit = group('Edit');
    btn(edit, '↶ Undo', () => (this.editor.undo(), this.refreshToolbarState()));
    btn(edit, '↷ Redo', () => (this.editor.redo(), this.refreshToolbarState()));
    btn(edit, 'Delete', () => (this.editor.deleteSelection(), this.refreshToolbarState()));

    const file = group('Level');
    const nameInput = document.createElement('input');
    nameInput.className = 'tb-input wide';
    nameInput.value = this.editor.level.name;
    nameInput.onchange = () => (this.editor.level.name = nameInput.value || 'Untitled');
    file.appendChild(nameInput);
    btn(file, '▶ Test', () => this.doTest());
    btn(file, '💾 Save', () => this.doSave());
    btn(file, '⤓ Export', () => this.doExport());
    btn(file, '🔗 Share', () => this.doShare());
    btn(file, '✕ Exit', () => this.hooks.onExit());
  }

  private buildParams(parent: HTMLElement, btn: (p: HTMLElement, l: string, f: () => void, a?: boolean) => HTMLButtonElement): void {
    const p = this.editor.place;
    const sizeInput = (key: 'w' | 'h') => {
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '1';
      inp.className = 'tb-input';
      inp.value = String(p[key]);
      inp.onchange = () => (p[key] = Math.max(1, Number(inp.value)));
      const l = document.createElement('span');
      l.className = 'tb-mini';
      l.textContent = key.toUpperCase();
      parent.appendChild(l);
      parent.appendChild(inp);
    };
    if (p.type === 'block' || p.type === 'platform') {
      sizeInput('w');
      sizeInput('h');
    } else if (p.type === 'portal') {
      for (const k of ['mode', 'gravity', 'speed'] as const) btn(parent, k, () => this.setPortalKind(k), p.portalKind === k);
      if (p.portalKind === 'mode') {
        for (const m of ['cube', 'ship', 'ball', 'ufo', 'wave'] as const)
          btn(parent, m, () => ((p.portalMode = m), this.refreshToolbarState()), p.portalMode === m);
      }
    } else if (p.type === 'pad') {
      for (const pw of ['yellow', 'pink', 'blue', 'red'] as const)
        btn(parent, pw, () => ((p.padPower = pw), this.refreshToolbarState()), p.padPower === pw);
    } else if (p.type === 'orb') {
      for (const pw of ['yellow', 'pink', 'blue', 'red', 'green'] as const)
        btn(parent, pw, () => ((p.orbPower = pw), this.refreshToolbarState()), p.orbPower === pw);
    }
  }

  private setTool(t: Tool): void {
    this.tool = t;
    this.buildToolbar();
  }
  private setPlaceType(t: LevelObjectType): void {
    this.tool = 'place';
    this.editor.place.type = t;
    this.buildToolbar();
  }
  private setPortalKind(k: PlaceSpec['portalKind']): void {
    this.editor.place.portalKind = k;
    this.buildToolbar();
  }
  private refreshToolbarState(): void {
    this.buildToolbar();
  }

  private doTest(): void {
    try {
      const json = this.editor.export();
      this.hooks.onTest(JSON.parse(json) as LevelData);
    } catch (e) {
      alert('Cannot test — level invalid: ' + (e as Error).message);
    }
  }

  private doSave(): void {
    try {
      const json = this.editor.export();
      saveCustomLevel(this.editor.level.name, JSON.parse(json) as LevelData);
      this.flash('Saved to browser storage');
    } catch (e) {
      alert('Cannot save — ' + (e as Error).message);
    }
  }

  private doExport(): void {
    try {
      const json = this.editor.export();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = this.editor.level.name.replace(/\s+/g, '-').toLowerCase() + '.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('Cannot export — ' + (e as Error).message);
    }
  }

  private doShare(): void {
    try {
      const url = shareURL(this.editor.level);
      navigator.clipboard?.writeText(url).catch(() => undefined);
      window.prompt('Share this level — copy the URL:', url);
    } catch (e) {
      alert('Cannot share — ' + (e as Error).message);
    }
  }

  private flash(msg: string): void {
    const el = document.createElement('div');
    el.className = 'editor-flash';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  /** Current world time (seconds) at a world X, for external callers. */
  worldXToTime(x: number): number {
    return xToTime(x, this.editor.level.speed, this.editor.level.beatOffset ?? 0);
  }
}
