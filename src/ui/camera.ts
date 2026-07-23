/**
 * Camera maps world coordinates (cells, Y-up) to screen pixels (Y-down).
 * It follows the player horizontally and keeps the ground near the bottom.
 */

export interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

export class Camera {
  /** How many world cells are visible vertically. */
  viewCellsY = 12;
  /** Player's horizontal screen position as a fraction of width. */
  anchorFrac = 0.32;
  /** World X at the left edge of the screen. */
  camX = 0;
  /** Screen Y (px) of world Y=0 (the ground). */
  groundScreenY = 0;
  cell = 32;
  /** Transient screen-space shake offset (px), set by the game feel layer. */
  shakeX = 0;
  shakeY = 0;

  private vp: Viewport = { width: 1, height: 1, dpr: 1 };

  resize(vp: Viewport): void {
    this.vp = vp;
    this.cell = vp.height / this.viewCellsY;
    // Ground sits ~78% down the screen, leaving headroom for jumps.
    this.groundScreenY = vp.height * 0.8;
  }

  follow(playerX: number): void {
    this.camX = playerX - (this.vp.width * this.anchorFrac) / this.cell;
  }

  worldToScreenX(wx: number): number {
    return (wx - this.camX) * this.cell + this.shakeX;
  }

  worldToScreenY(wy: number): number {
    return this.groundScreenY - wy * this.cell + this.shakeY;
  }

  get width(): number {
    return this.vp.width;
  }
  get height(): number {
    return this.vp.height;
  }

  /** Left/right world X currently visible (for culling). */
  visibleRange(): { min: number; max: number } {
    return { min: this.camX - 1, max: this.camX + this.vp.width / this.cell + 1 };
  }
}
