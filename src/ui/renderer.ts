/**
 * Canvas 2D renderer. Pure drawing — reads world/player state, never mutates
 * simulation numbers. Objects outside the camera range are culled.
 */

import type { LevelData, LevelObject } from '../game/level';
import { platformPos } from '../game/collision';
import type { PlayerState } from '../game/state';
import { Camera } from './camera';
import { DEFAULT_PALETTE, type Palette } from './palette';

export interface RenderOptions {
  showHitboxes: boolean;
  palette: Palette;
}

export class Renderer {
  readonly camera = new Camera();
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  palette: Palette = DEFAULT_PALETTE;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.resize({ width: w, height: h, dpr });
  }

  clearBackground(): void {
    const { ctx, camera } = this;
    const g = ctx.createLinearGradient(0, 0, 0, camera.height);
    g.addColorStop(0, this.palette.bgTop);
    g.addColorStop(1, this.palette.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, camera.width, camera.height);
  }

  drawGrid(): void {
    const { ctx, camera } = this;
    ctx.strokeStyle = this.palette.grid;
    ctx.lineWidth = 1;
    const { min, max } = camera.visibleRange();
    ctx.beginPath();
    for (let x = Math.floor(min); x <= Math.ceil(max); x++) {
      const sx = camera.worldToScreenX(x);
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, camera.height);
    }
    for (let y = 0; y <= camera.viewCellsY; y++) {
      const sy = camera.worldToScreenY(y);
      ctx.moveTo(0, sy);
      ctx.lineTo(camera.width, sy);
    }
    ctx.stroke();
  }

  /** Full-screen white flash (death feedback); `a` in [0,1]. */
  drawFlash(a: number): void {
    if (a <= 0) return;
    const { ctx, camera } = this;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, camera.width, camera.height);
    ctx.restore();
  }

  drawGround(): void {
    const { ctx, camera } = this;
    const y = camera.worldToScreenY(0);
    ctx.fillStyle = this.palette.ground;
    ctx.fillRect(0, y, camera.width, camera.height - y);
    ctx.strokeStyle = this.palette.groundEdge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(camera.width, y);
    ctx.stroke();
  }

  drawObjects(level: LevelData, options: RenderOptions, time = 0): void {
    const { camera } = this;
    const { min, max } = camera.visibleRange();
    for (const obj of level.objects) {
      if (obj.x < min - 5 || obj.x > max + 5) continue;
      this.drawObject(obj, options, time);
    }
  }

  private drawObject(obj: LevelObject, options: RenderOptions, time: number): void {
    const { ctx, camera, palette } = this;
    const cell = camera.cell;
    switch (obj.type) {
      case 'block':
      case 'platform': {
        let ox = obj.x;
        let oy = obj.y;
        if (obj.type === 'platform') {
          const pos = platformPos({ path: obj.path, period: obj.period, w: obj.w ?? 1, h: obj.h ?? 1 }, time);
          ox = pos.x;
          oy = pos.y;
        }
        const w = (obj.w ?? 1) * cell;
        const h = (obj.h ?? 1) * cell;
        const sx = camera.worldToScreenX(ox - (obj.w ?? 1) / 2);
        const sy = camera.worldToScreenY(oy + (obj.h ?? 1));
        ctx.fillStyle = obj.type === 'platform' ? palette.pad : palette.block;
        ctx.strokeStyle = palette.blockEdge;
        ctx.lineWidth = 2;
        this.roundRect(sx, sy, w, h, 3);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'spike': {
        const cx = camera.worldToScreenX(obj.x);
        const base = camera.worldToScreenY(obj.y);
        const tip = camera.worldToScreenY(obj.y + 1);
        const halfW = 0.5 * cell;
        ctx.fillStyle = palette.spike;
        ctx.strokeStyle = palette.spikeEdge;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, base);
        ctx.lineTo(cx, tip);
        ctx.lineTo(cx + halfW, base);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'portal': {
        const color =
          obj.kind === 'mode'
            ? palette.portalMode
            : obj.kind === 'gravity'
              ? palette.portalGravity
              : palette.portalSpeed;
        const cx = camera.worldToScreenX(obj.x);
        const top = camera.worldToScreenY(obj.y + 2);
        this.drawPortal(cx, top, cell, color);
        break;
      }
      case 'orb': {
        const cx = camera.worldToScreenX(obj.x);
        const cy = camera.worldToScreenY(obj.y + 0.5);
        ctx.fillStyle = palette.orb;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
      case 'pad': {
        const cx = camera.worldToScreenX(obj.x);
        const base = camera.worldToScreenY(obj.y);
        ctx.fillStyle = palette.pad;
        ctx.fillRect(cx - cell * 0.4, base - cell * 0.15, cell * 0.8, cell * 0.15);
        break;
      }
    }

    if (options.showHitboxes) this.drawHitboxOutline(obj);
  }

  private drawPortal(cx: number, top: number, cell: number, color: string): void {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85;
    this.roundRect(cx - cell * 0.28, top, cell * 0.56, cell * 2, cell * 0.28);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawHitboxOutline(obj: LevelObject): void {
    // Draws the actual collision box so players can learn fair hitboxes.
    const { ctx, camera } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,80,120,0.8)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    let cxw = obj.x;
    let cyw = obj.y + 0.5;
    let hw = 0.5;
    let hh = 0.5;
    if (obj.type === 'block' || obj.type === 'platform') {
      const w = obj.w ?? 1;
      const h = obj.h ?? 1;
      cyw = obj.y + h / 2;
      hw = w / 2;
      hh = h / 2;
    } else if (obj.type === 'spike') {
      cyw = obj.y + 0.28;
      hw = 0.32;
      hh = 0.28;
    }
    const sx = camera.worldToScreenX(cxw - hw);
    const sy = camera.worldToScreenY(cyw + hh);
    ctx.strokeRect(sx, sy, hw * 2 * camera.cell, hh * 2 * camera.cell);
    ctx.restore();
  }

  drawCheckpoints(xs: number[]): void {
    const { ctx, camera } = this;
    const { min, max } = camera.visibleRange();
    ctx.save();
    ctx.strokeStyle = 'rgba(120,255,160,0.7)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    for (const x of xs) {
      if (x < min || x > max) continue;
      const sx = camera.worldToScreenX(x);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, camera.height);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draw the mode-specific sprite at the origin (caller sets transform/style). */
  private playerShape(mode: PlayerState['mode'], size: number): void {
    const { ctx, palette } = this;
    const h = size / 2;
    switch (mode) {
      case 'ship':
      case 'wave':
        ctx.beginPath();
        ctx.moveTo(h, 0);
        ctx.lineTo(-h, -h * 0.8);
        ctx.lineTo(-h * 0.4, 0);
        ctx.lineTo(-h, h * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'ball':
        ctx.beginPath();
        ctx.arc(0, 0, h, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'ufo':
        ctx.beginPath();
        ctx.ellipse(0, h * 0.15, h, h * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -h * 0.15, h * 0.5, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        break;
      default:
        this.roundRect(-h, -h, size, size, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = palette.bgBottom;
        this.roundRect(-size * 0.18, -size * 0.18, size * 0.36, size * 0.36, 3);
        ctx.fill();
    }
  }

  /** Translucent echo of the best run. */
  drawGhost(px: number, py: number, rotation: number, mode: PlayerState['mode']): void {
    const { ctx, camera } = this;
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.translate(camera.worldToScreenX(px), camera.worldToScreenY(py));
    ctx.rotate(-rotation);
    ctx.fillStyle = '#cfd6ff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    this.playerShape(mode, camera.cell * 0.92);
    ctx.restore();
  }

  /** Death heatmap overlay: taller/brighter bars where the player dies more. */
  drawHeatmap(heat: Record<number, number>): void {
    const { ctx, camera } = this;
    const { min, max } = camera.visibleRange();
    let peak = 1;
    for (const k in heat) peak = Math.max(peak, heat[k]);
    ctx.save();
    for (const k in heat) {
      const x = Number(k);
      if (x < min - 1 || x > max + 1) continue;
      const t = heat[x] / peak;
      const sx = camera.worldToScreenX(x);
      const w = camera.cell;
      ctx.fillStyle = `rgba(255,${Math.round(90 - t * 70)},${Math.round(80 - t * 60)},${0.15 + t * 0.5})`;
      ctx.fillRect(sx, 0, w, camera.height);
    }
    ctx.restore();
  }

  drawPlayer(px: number, py: number, rotation: number, p: PlayerState, options: RenderOptions): void {
    const { ctx, camera, palette } = this;
    const sx = camera.worldToScreenX(px);
    const sy = camera.worldToScreenY(py);
    const size = camera.cell * 0.92; // sprite is slightly under a cell

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-rotation); // world Y-up -> screen Y-down
    ctx.fillStyle = palette.player;
    ctx.strokeStyle = palette.playerEdge;
    ctx.lineWidth = 2.5;
    this.playerShape(p.mode, size);
    ctx.restore();

    if (options.showHitboxes) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120,255,140,0.9)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      const hs = p.half * camera.cell;
      ctx.strokeRect(sx - hs, sy - hs, hs * 2, hs * 2);
      ctx.restore();
    }
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const { ctx } = this;
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }
}
