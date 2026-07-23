/** On-canvas HUD: level name, attempt counter, and a progress bar. */

import type { Palette } from './palette';

export function drawHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  palette: Palette,
  info: { name: string; attempts: number; progress: number },
): void {
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.font = '600 15px system-ui, sans-serif';

  // Progress bar across the top.
  const barW = width - 40;
  const barX = 20;
  const barY = 16;
  const barH = 8;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRectPath(ctx, barX, barY, barW, barH, 4);
  ctx.fill();
  ctx.fillStyle = palette.player;
  roundRectPath(ctx, barX, barY, Math.max(0, barW * info.progress), barH, 4);
  ctx.fill();

  ctx.fillStyle = palette.text;
  ctx.fillText(info.name, 20, 32);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText(`Attempt ${info.attempts}`, width - 20, 32);
  ctx.fillText(`${Math.round(info.progress * 100)}%`, width - 20, 52);

  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
