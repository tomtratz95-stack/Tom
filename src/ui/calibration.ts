/**
 * Audio-latency calibration via a tap-to-beat test. A metronome clicks at a
 * fixed interval; the player taps along. The median offset between taps and the
 * nearest click estimates the output latency, which is stored and used to shift
 * song time so gameplay lines up with what the player hears.
 */

import type { AudioEngine } from '../engine/audio';

const INTERVAL = 0.5; // seconds between clicks (120 BPM)
const CLICKS = 12;

export class Calibration {
  private el: HTMLDivElement;
  private audio: AudioEngine;
  private clickTimes: number[] = [];
  private taps: number[] = [];
  private onDone: ((offset: number) => void) | null = null;
  private running = false;
  private raf = 0;

  constructor(audio: AudioEngine) {
    this.audio = audio;
    this.el = document.createElement('div');
    this.el.className = 'overlay hidden';
    document.body.appendChild(this.el);
  }

  async start(onDone: (offset: number) => void): Promise<void> {
    this.onDone = onDone;
    this.taps = [];
    this.clickTimes = [];
    await this.audio.ensureContext();

    const t0 = this.audio.now + 0.6;
    for (let k = 0; k < CLICKS; k++) {
      const t = t0 + k * INTERVAL;
      this.clickTimes.push(t);
      this.audio.scheduleClick(t);
    }
    this.running = true;
    this.render();
    this.el.classList.remove('hidden');
    window.addEventListener('keydown', this.onKey);
    this.el.addEventListener('pointerdown', this.onTap);
    this.tick();
  }

  private tick = (): void => {
    if (!this.running) return;
    this.render();
    const last = this.clickTimes[this.clickTimes.length - 1];
    if (this.audio.now > last + INTERVAL) {
      this.finish();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      e.preventDefault();
      this.registerTap();
    } else if (e.code === 'Escape') {
      this.cancel();
    }
  };

  private onTap = (e: Event): void => {
    e.preventDefault();
    this.registerTap();
  };

  private registerTap(): void {
    if (!this.running) return;
    const now = this.audio.now;
    // Ignore taps before the metronome has started.
    if (now < this.clickTimes[0] - INTERVAL / 2) return;
    let best = Infinity;
    for (const c of this.clickTimes) {
      const d = now - c;
      if (Math.abs(d) < Math.abs(best)) best = d;
    }
    if (Math.abs(best) <= INTERVAL / 2) this.taps.push(best);
    this.render();
  }

  private median(xs: number[]): number {
    if (xs.length === 0) return 0;
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  private finish(): void {
    const offset = Math.max(-0.25, Math.min(0.25, this.median(this.taps)));
    this.teardown();
    this.onDone?.(offset);
  }

  cancel(): void {
    this.teardown();
    this.onDone?.(this.audio.latencyOffset);
  }

  private teardown(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey);
    this.el.removeEventListener('pointerdown', this.onTap);
    this.el.classList.add('hidden');
  }

  private render(): void {
    const off = this.median(this.taps);
    this.el.innerHTML = `
      <h1>Calibrate Audio</h1>
      <p style="margin:0">Tap <b>Space</b> (or the screen) on every click.</p>
      <p class="hint">Taps: ${this.taps.length}/${CLICKS} &nbsp;·&nbsp; current offset: ${(off * 1000).toFixed(0)} ms</p>
      <p class="hint">Press Esc to cancel.</p>`;
  }
}
