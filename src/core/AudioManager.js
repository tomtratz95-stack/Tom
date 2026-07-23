// Procedural sound effects & ambient music via the Web Audio API.
// No external audio files required — everything is synthesised at runtime.
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.enabled = true;
    this._musicTimer = null;
  }

  _ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.25;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.6;
    this.sfxGain.connect(this.master);
  }

  resume() { this._ensure(); this.ctx.resume?.(); }

  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.7 : 0;
  }

  _tone(freq, dur, type = 'sine', gain = 0.3, target = null, slideTo = null) {
    if (!this.enabled) return;
    this._ensure();
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(target || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  click()     { this._tone(520, 0.08, 'square', 0.18); }
  select()    { this._tone(660, 0.1, 'triangle', 0.2); this._tone(880, 0.12, 'triangle', 0.12); }
  paint()     { this._tone(300 + Math.random()*120, 0.06, 'sawtooth', 0.08); }
  scan()      { this._tone(400, 0.5, 'sine', 0.18, null, 1400); }
  ping()      { this._tone(1200, 0.25, 'sine', 0.2, null, 600); }
  ability()   { this._tone(200, 0.2, 'sawtooth', 0.15, null, 500); }
  found()     { this._tone(880, 0.12, 'square', 0.25); setTimeout(()=>this._tone(1320,0.18,'square',0.2),90); }
  tagged()    { this._tone(160, 0.4, 'sawtooth', 0.3, null, 60); }
  jump()      { this._tone(300, 0.14, 'sine', 0.14, null, 620); }
  win()       { [523,659,784,1046].forEach((f,i)=>setTimeout(()=>this._tone(f,0.3,'triangle',0.22),i*140)); }
  lose()      { [440,349,262].forEach((f,i)=>setTimeout(()=>this._tone(f,0.35,'sawtooth',0.2,null,f*0.6),i*180)); }
  countdown() { this._tone(700, 0.12, 'square', 0.2); }

  // Simple evolving ambient pad while in a match.
  startMusic() {
    if (!this.enabled) return;
    this._ensure();
    this.stopMusic();
    const scale = [0, 3, 5, 7, 10, 12];
    const root = 174.6;
    let step = 0;
    const play = () => {
      const n = scale[Math.floor(Math.random()*scale.length)] + (Math.random()<0.3?12:0);
      const f = root * Math.pow(2, n/12);
      this._tone(f, 1.6, 'sine', 0.06, this.musicGain);
      if (step % 4 === 0) this._tone(root/2, 2.2, 'triangle', 0.05, this.musicGain);
      step++;
    };
    play();
    this._musicTimer = setInterval(play, 900);
  }
  stopMusic() { if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; } }
}
