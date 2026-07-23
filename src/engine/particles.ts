/**
 * Pooled particle system for jump dust, death bursts and the player trail.
 * Uses {@link ObjectPool} so steady-state play allocates nothing.
 */

import { ObjectPool } from './pool';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

function make(): Particle {
  return { x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 0.1, color: '#fff', gravity: 0 };
}

function reset(p: Particle): void {
  p.life = 0;
}

export class ParticleSystem {
  private pool = new ObjectPool<Particle>(make, reset, 256);

  get count(): number {
    return this.pool.activeCount;
  }

  private spawn(cfg: Partial<Particle>): void {
    const p = this.pool.acquire();
    p.x = cfg.x ?? 0;
    p.y = cfg.y ?? 0;
    p.vx = cfg.vx ?? 0;
    p.vy = cfg.vy ?? 0;
    p.maxLife = cfg.maxLife ?? 0.5;
    p.life = p.maxLife;
    p.size = cfg.size ?? 0.12;
    p.color = cfg.color ?? '#ffffff';
    p.gravity = cfg.gravity ?? 0;
  }

  /** Small dust puff (jump / land). */
  puff(x: number, y: number, color: string, seed = 0): void {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + seed;
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * 2,
        vy: Math.abs(Math.sin(a)) * 2 + 1,
        maxLife: 0.35,
        size: 0.1,
        color,
        gravity: -8,
      });
    }
  }

  /** Death explosion. */
  burst(x: number, y: number, color: string): void {
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 7;
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        maxLife: 0.5 + Math.random() * 0.4,
        size: 0.08 + Math.random() * 0.14,
        color,
        gravity: -10,
      });
    }
  }

  /** Fading trail dot behind the player. */
  trail(x: number, y: number, color: string): void {
    this.spawn({ x, y, vx: -1, vy: 0, maxLife: 0.3, size: 0.14, color, gravity: 0 });
  }

  update(dt: number): void {
    this.pool.forEachActive((p) => {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return true;
    });
  }

  clear(): void {
    this.pool.releaseAll();
  }

  /** Draw via a world→screen mapper and a cell size. */
  draw(
    ctx: CanvasRenderingContext2D,
    toX: (x: number) => number,
    toY: (y: number) => number,
    cell: number,
  ): void {
    this.pool.forEachActive((p) => {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * cell;
      ctx.fillRect(toX(p.x) - s / 2, toY(p.y) - s / 2, s, s);
      return true;
    });
    ctx.globalAlpha = 1;
  }
}
