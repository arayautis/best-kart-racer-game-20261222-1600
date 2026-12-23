// audio.js — every sound synthesised with WebAudio: engine hum that
// tracks speed, drift hiss, item chimes, rocket whoosh, count beeps,
// a little sunset marimba loop. No audio files, no network.
export class SoundBank {
  constructor() {
    this.ctx = null; this.engine = null; this.engineGain = null;
    this.muted = false; this.musicTimer = 0; this.note = 0;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned saws through a lowpass = kart engine.
    this.engine = this.ctx.createOscillator(); this.engine.type = "sawtooth";
    this.engine2 = this.ctx.createOscillator(); this.engine2.type = "square";
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engine.connect(filter); this.engine2.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engine.start(); this.engine2.start();
  }
  setEngine(speedFrac, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedFrac * 165 + (drifting ? 18 : 0);
    this.engine.frequency.setTargetAtTime(freq, t, 0.05);
    this.engine2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
    this.engineGain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.035 + speedFrac * 0.05, t, 0.08);
  }
  tone(freq, dur, type = "sine", vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.12, freq = 1200) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  beep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.22, "square", 0.12); }
  pickup() { this.tone(880, 0.12, "sine", 0.14); this.tone(1320, 0.18, "sine", 0.12, null, 0.07); }
  boost() { this.noise(0.45, 0.10, 900); this.tone(300, 0.4, "sawtooth", 0.05, 900); }
  rocket() { this.noise(0.6, 0.12, 1800); }
  boom() { this.noise(0.35, 0.2, 300); this.tone(140, 0.35, "sine", 0.2, 45); }
  spin() { this.tone(700, 0.5, "triangle", 0.14, 180); }
  shieldPop() { this.tone(1200, 0.2, "sine", 0.14, 500); }
  bump() { this.noise(0.08, 0.07, 500); }
  lap(finalLap) {
    const base = finalLap ? [660, 880, 1100, 1320] : [660, 880];
    base.forEach((f, i) => this.tone(f, 0.22, "triangle", 0.14, null, i * 0.11));
  }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, "triangle", 0.15, null, i * 0.16));
  }
  // Gentle marimba loop under the race (pentatonic, sunset mood).
  music(dt, racing) {
    if (!this.ctx || this.muted || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.42;
    const scale = [392, 440, 523, 587, 659, 784];
    const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 3, 2, 4, 3, 2, 1];
    const f = scale[pattern[this.note % pattern.length]];
    this.note++;
    this.tone(f, 0.38, "sine", 0.045);
    if (this.note % 8 === 0) this.tone(f / 2, 0.8, "triangle", 0.05);
  }
}
