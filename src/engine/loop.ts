/**
 * Fixed-timestep game loop with an accumulator.
 *
 * Physics advances in discrete, deterministic ticks of `FIXED_DT` seconds
 * regardless of frame rate. Rendering is decoupled and receives an `alpha`
 * interpolation factor so motion stays smooth between physics ticks.
 *
 * This determinism is the foundation for ghost replays (M4): the same input
 * sequence fed through the same tick count always yields the same state.
 */

/** 240 Hz physics — small enough for precise, fair collision. */
export const FIXED_DT = 1 / 240;

/** Guard so a background-tab stall can't trigger a "spiral of death". */
const MAX_FRAME_TIME = 0.25;

export interface LoopCallbacks {
  /** Advance the simulation by exactly FIXED_DT seconds. */
  update(dt: number): void;
  /** Draw. `alpha` in [0,1) is how far we are into the next physics tick. */
  render(alpha: number): void;
}

export class GameLoop {
  /** Real-time scaling for slow-motion practice (1 = normal). Physics still
   *  ticks at FIXED_DT — we just feed fewer real seconds into the accumulator. */
  timeScale = 1;
  private accumulator = 0;
  private lastTime = 0;
  private rafId = 0;
  private running = false;
  private readonly cb: LoopCallbacks;

  constructor(cb: LoopCallbacks) {
    this.cb = cb;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  get isRunning(): boolean {
    return this.running;
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);

    let frameTime = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (frameTime > MAX_FRAME_TIME) frameTime = MAX_FRAME_TIME;

    this.accumulator += frameTime * this.timeScale;
    while (this.accumulator >= FIXED_DT) {
      this.cb.update(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const alpha = this.accumulator / FIXED_DT;
    this.cb.render(alpha);
  };
}
