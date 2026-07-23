/**
 * Web Audio playback + an audio clock for music synchronisation.
 *
 * Song time is read from `AudioContext.currentTime` (a high-resolution audio
 * clock), not from frame time, so obstacles stay locked to the beat even if
 * rendering hitches. A user-set `latencyOffset` compensates for output/display
 * latency (calibrated in M5).
 *
 * When a level's `audio` is `synth:<name>`, a chiptune is generated
 * procedurally — no external, copyrighted assets are shipped. A real audio URL
 * is fetched and decoded instead.
 */

export interface TrackData {
  samples: Float32Array; // mono, for waveform display (M3)
  sampleRate: number;
  duration: number;
  buffer?: AudioBuffer;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private track: TrackData | null = null;
  private startedAtCtx = 0;
  private startOffset = 0;
  private playing = false;

  /** Perceived audio latency in seconds (calibrated by the player). */
  latencyOffset = 0;
  volume = 0.6;
  muted = false;

  get available(): boolean {
    return typeof AudioContext !== 'undefined' || typeof (globalThis as any).webkitAudioContext !== 'undefined';
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  async ensureContext(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const Ctor: typeof AudioContext =
      (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext;
    this.ctx = new Ctor();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = this.muted ? 0 : this.volume;
    this.gain.connect(this.ctx.destination);
  }

  async loadTrack(spec: string, bpm: number): Promise<void> {
    await this.ensureContext();
    if (!this.ctx) return;
    if (spec.startsWith('synth:')) {
      this.track = synthChiptune(this.ctx.sampleRate, bpm, spec.slice('synth:'.length));
      this.track.buffer = toAudioBuffer(this.ctx, this.track);
    } else {
      const res = await fetch(spec);
      const arr = await res.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(arr);
      this.track = {
        samples: buffer.getChannelData(0).slice(),
        sampleRate: buffer.sampleRate,
        duration: buffer.duration,
        buffer,
      };
    }
  }

  play(fromSeconds = 0): void {
    if (!this.ctx || !this.track?.buffer || !this.gain) return;
    this.stop();
    const src = this.ctx.createBufferSource();
    src.buffer = this.track.buffer;
    src.loop = true;
    src.connect(this.gain);
    src.start(0, fromSeconds % this.track.duration);
    this.source = src;
    this.startedAtCtx = this.ctx.currentTime;
    this.startOffset = fromSeconds;
    this.playing = true;
  }

  stop(): void {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        /* already stopped */
      }
      this.source.disconnect();
      this.source = null;
    }
    this.playing = false;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.gain) this.gain.gain.value = m ? 0 : this.volume;
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.gain && !this.muted) this.gain.gain.value = v;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /** Current song time in seconds, latency-compensated. */
  get time(): number {
    if (!this.ctx || !this.playing) return this.startOffset;
    return this.startOffset + (this.ctx.currentTime - this.startedAtCtx) - this.latencyOffset;
  }

  get trackData(): TrackData | null {
    return this.track;
  }

  /** High-resolution audio clock time (seconds), or 0 if no context. */
  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** Schedule a short metronome click at audio time `at` (for calibration). */
  scheduleClick(at: number): void {
    if (!this.ctx || !this.gain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.value = 1500;
    osc.type = 'square';
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.5, at + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    osc.connect(g);
    g.connect(this.gain);
    osc.start(at);
    osc.stop(at + 0.06);
  }
}

// --- procedural chiptune -------------------------------------------------

function toAudioBuffer(ctx: BaseAudioContext, t: TrackData): AudioBuffer {
  const buf = ctx.createBuffer(1, t.samples.length, t.sampleRate);
  buf.getChannelData(0).set(t.samples);
  return buf;
}

const NOTE: Record<string, number> = {
  A2: 110, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196,
  A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440,
};

/** Simple looping chiptune: square bass, arpeggio, kick and hats. */
export function synthChiptune(sampleRate: number, bpm: number, _variant: string): TrackData {
  const beat = 60 / bpm;
  const bars = 8;
  const beatsPerBar = 4;
  const totalBeats = bars * beatsPerBar;
  const duration = totalBeats * beat;
  const n = Math.floor(duration * sampleRate);
  const out = new Float32Array(n);

  // i–VI–III–VII in A minor-ish, one chord per bar (repeated across 8 bars).
  const roots = ['A2', 'F3', 'C3', 'G3', 'A2', 'F3', 'C3', 'E3'];
  const arps: Record<string, string[]> = {
    A2: ['A3', 'C4', 'E4', 'C4'],
    F3: ['F3', 'A3', 'C4', 'A3'],
    C3: ['C4', 'E4', 'G4', 'E4'],
    G3: ['G3', 'D4', 'G4', 'D4'],
    E3: ['E3', 'G3', 'E4', 'G3'],
  };

  const square = (ph: number) => (ph % 1 < 0.5 ? 1 : -1);
  const tri = (ph: number) => {
    const x = ph % 1;
    return x < 0.5 ? 4 * x - 1 : 3 - 4 * x;
  };

  for (let i = 0; i < n; i++) {
    const time = i / sampleRate;
    const beatPos = time / beat;
    const bar = Math.floor(beatPos / beatsPerBar) % bars;
    const root = roots[bar];
    const inBeat = beatPos % 1;
    const eighth = Math.floor((beatPos % 1) * 2);
    const arpIdx = Math.floor(beatPos % 4);

    // Bass (square), gentle decay each beat.
    const bassF = NOTE[root] ?? 110;
    const bassEnv = Math.exp(-inBeat * 1.5) * 0.5 + 0.15;
    let s = square(time * bassF) * 0.16 * bassEnv;

    // Arp (triangle), eighth notes.
    const arpNotes = arps[root] ?? ['A3', 'C4', 'E4', 'C4'];
    const arpF = NOTE[arpNotes[(arpIdx + eighth) % arpNotes.length]] ?? 220;
    const arpEnv = Math.exp(-(beatPos % 0.5) * 6) * 0.9 + 0.1;
    s += tri(time * arpF) * 0.1 * arpEnv;

    // Kick on every beat.
    const kEnv = Math.exp(-inBeat * 16);
    const kickF = 120 * Math.exp(-inBeat * 8) + 45;
    s += Math.sin(time * kickF * Math.PI * 2) * 0.35 * kEnv;

    // Hi-hat on the offbeat (filtered noise-ish).
    if (eighth === 1) {
      const hEnv = Math.exp(-(inBeat - 0.5) * (inBeat - 0.5) * 400);
      s += (Math.random() * 2 - 1) * 0.05 * hEnv;
    }

    out[i] = Math.tanh(s * 1.4) * 0.9;
  }

  return { samples: out, sampleRate, duration };
}
