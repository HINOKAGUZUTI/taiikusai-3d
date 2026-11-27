// WebAudio だけで鳴らす効果音と BGM(音源ファイルなし)
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// オリジナルの行進曲風ループ(8分音符 32 個 / ベースは 4分音符 16 個)
const MELODY = [
  67, 72, 76, 72, 79, 76, 72, 76,
  77, 74, 71, 74, 79, 77, 74, 71,
  76, 72, 79, 76, 84, 79, 76, 72,
  74, 79, 77, 74, 72, null, 72, null,
];
const BASS = [48, 55, 48, 55, 43, 50, 43, 50, 48, 55, 48, 55, 43, 50, 48, 48];

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmOn = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // 観客のざわめき(ループ)
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.5;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0;
    src.connect(bp).connect(this.crowdGain).connect(this.master);
    src.start();

    this.bgmGain = ctx.createGain();
    this.bgmGain.gain.value = 0.9;
    this.bgmGain.connect(this.master);
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.now, 0.05);
  }

  tone(freq, dur, { type = 'square', vol = 0.2, when = 0, slide = null, attack = 0.005, bus = null } = {}) {
    if (!this.ctx) return;
    const t = this.now + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus || this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst(dur, { vol = 0.4, freq = 2000, type = 'lowpass', q = 0.7, when = 0, attack = 0.002 } = {}) {
    if (!this.ctx) return;
    const t = this.now + when;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  pistol() {
    this.noiseBurst(0.4, { vol: 1.0, freq: 3500 });
    this.tone(160, 0.18, { type: 'sine', vol: 0.6, slide: 40 });
  }

  whistle(dur = 0.5) {
    if (!this.ctx) return;
    const t = this.now;
    const o = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 2900;
    lfo.frequency.value = 32;
    lfoG.gain.value = 140;
    lfo.connect(lfoG).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    g.gain.setValueAtTime(0.18, t + dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
  }

  beep(hi = false) {
    this.tone(hi ? 1320 : 880, hi ? 0.35 : 0.15, { type: 'square', vol: 0.12 });
  }

  pop() {
    this.tone(600, 0.12, { type: 'sine', vol: 0.3, slide: 1300 });
  }

  step() {
    this.tone(180 + Math.random() * 40, 0.05, { type: 'triangle', vol: 0.08, slide: 90 });
  }

  drum(accent = false) {
    this.tone(accent ? 130 : 100, 0.22, { type: 'sine', vol: accent ? 0.7 : 0.45, slide: 45 });
    this.noiseBurst(0.05, { vol: 0.15, freq: 4000, type: 'highpass' });
  }

  good() {
    this.tone(880, 0.08, { type: 'square', vol: 0.1 });
    this.tone(1320, 0.12, { type: 'square', vol: 0.1, when: 0.06 });
  }

  bad() {
    this.tone(220, 0.22, { type: 'sawtooth', vol: 0.12, slide: 110 });
  }

  cheer(dur = 2, vol = 0.45) {
    if (!this.ctx) return;
    const t = this.now;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 0.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  setCrowd(level) {
    if (this.crowdGain) this.crowdGain.gain.setTargetAtTime(level * 0.1, this.now, 0.4);
  }

  fanfare() {
    const seq = [
      [72, 0, 0.15], [76, 0.15, 0.15], [79, 0.3, 0.15], [84, 0.45, 0.5],
      [79, 0.95, 0.15], [84, 1.1, 0.8],
    ];
    for (const [n, w, d] of seq) {
      this.tone(midi(n), d, { type: 'square', vol: 0.12, when: w });
      this.tone(midi(n - 12), d, { type: 'triangle', vol: 0.15, when: w });
    }
  }

  startBGM() {
    if (!this.ctx || this.bgmOn) return;
    this.bgmOn = true;
    this.bgmGain.gain.cancelScheduledValues(this.now);
    this.bgmGain.gain.setTargetAtTime(0.9, this.now, 0.1);
    const eighth = 60 / 140 / 2;
    let step = 0;
    let next = this.now + 0.1;
    this.bgmTimer = setInterval(() => {
      while (next < this.now + 0.15) {
        const m = MELODY[step % 32];
        if (m) this.tone(midi(m), eighth * 0.9, { type: 'square', vol: 0.045, when: next - this.now, bus: this.bgmGain });
        if (step % 2 === 0) {
          const b = BASS[(step / 2) % 16];
          this.tone(midi(b), eighth * 1.6, { type: 'triangle', vol: 0.13, when: next - this.now, bus: this.bgmGain });
        }
        if (step % 4 === 2) this.noiseBurst(0.04, { vol: 0.05, freq: 6000, type: 'highpass', when: next - this.now });
        step++;
        next += eighth;
      }
    }, 25);
  }

  stopBGM() {
    if (!this.bgmOn) return;
    this.bgmOn = false;
    clearInterval(this.bgmTimer);
    this.bgmGain.gain.setTargetAtTime(0, this.now, 0.15);
  }
}
