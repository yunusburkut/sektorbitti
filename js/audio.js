import { rand, pick, clamp } from './util.js';

// Lisansı sende olan bir müzik dosyası kullanmak istersen: dosyayı bu klasörün yanına koy,
// yolunu yaz (ör. 'muzik.mp3'). Boşken oyunun kendi bestesi çalar.
const MUSIC_FILE = '';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// Özgün beste: 7/8 (3+2+2), re hicaz. Bir adım = bir sekizlik.
const STEP = 0.29;
const CHORDS = ['D', 'D', 'G', 'D', 'E', 'C', 'E', 'D'];
const ROOT = { D: 38, G: 43, E: 39, C: 36 };
const RIFF = {
  D: [50, 57, 62, 63, 62, 60, 57], G: [55, 62, 67, 70, 69, 67, 62],
  E: [51, 58, 63, 67, 63, 62, 58], C: [48, 55, 60, 63, 60, 58, 55],
};
const PAD = { D: [50, 57, 62], G: [50, 55, 58], E: [51, 55, 58], C: [48, 55, 60] };
// Ölçü başına [başlangıç, süre, nota]
const LEAD = [
  [[0, 3, 69], [3, 2, 70], [5, 2, 69]], [[0, 5, 66], [5, 1, 67], [6, 1, 69]], [[0, 3, 67], [3, 2, 70], [5, 2, 74]], [[0, 6, 69]],
  [[0, 2, 75], [2, 1, 74], [3, 2, 72], [5, 2, 70]], [[0, 3, 72], [3, 2, 70], [5, 2, 67]], [[0, 2, 66], [2, 1, 67], [3, 2, 63], [5, 2, 66]], [[0, 6, 62]],
];

const HICAZ = [0, 1, 4, 5, 7, 8, 10];

export class Sound {
  constructor() { this.muted = false; this.level = 0; this.volume = 0.85; this.last = {}; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    c.resume();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.release.value = 0.18;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.62; this.music.connect(this.master);
    const rev = c.createConvolver();
    rev.buffer = this.#buf(2.2, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * 0.5, 2);
    this.wet = c.createGain(); this.wet.gain.value = 0.34; this.wet.connect(rev).connect(this.music);
    this.#samples(); this.#loops();
    if (MUSIC_FILE) {
      const el = new Audio(MUSIC_FILE); el.loop = true;
      c.createMediaElementSource(el).connect(this.music); el.play().catch(() => {});
      this.file = el;
    } else {
      this.step = 0; this.next = c.currentTime + 0.1;
      this.timer = setInterval(() => this.#schedule(), 60);
    }
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.03); }

  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); if (this.file) on ? this.file.pause() : this.file.play().catch(() => {}); }

  #buf(dur, fn, ch = 1) {
    const sr = this.ctx.sampleRate, n = (dur * sr) | 0, b = this.ctx.createBuffer(ch, n, sr);
    for (let k = 0; k < ch; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = fn(i / sr, i); }
    return b;
  }

  // Karplus-Strong: tel çekme sesi, iki hafif akortsuz tel.
  #pluck(midi) {
    const sr = this.ctx.sampleRate, n = (1.5 * sr) | 0, out = new Float32Array(n);
    for (const det of [1, 1.0035]) {
      const total = sr / (hz(midi) * det) - 0.5, N = Math.floor(total), fr = total - N, y = new Float32Array(n);
      let prev = 0, lp = 0;
      for (let i = 0; i < n; i++) {
        if (i <= N + 1) { lp += ((Math.random() * 2 - 1) - lp) * 0.55; y[i] = lp; continue; }
        const d = y[i - N] + (y[i - N - 1] - y[i - N]) * fr;
        y[i] = 0.9965 * 0.5 * (d + prev); prev = d;
      }
      for (let i = 0; i < n; i++) out[i] += y[i] * 0.7;
    }
    const b = this.ctx.createBuffer(1, n, sr); b.copyToChannel(out, 0); return b;
  }

  // Kısa çizgi film çığlığı: testere dalga + iki formant.
  #yelp(f0, dur, vowel) {
    const sr = this.ctx.sampleRate; let ph = 0;
    const res = vowel.map((f) => { const r = Math.exp(-Math.PI * 110 / sr); return { a: 2 * r * Math.cos(2 * Math.PI * f / sr), b: -r * r, x: 0, y: 0 }; });
    return this.#buf(dur, (t) => {
      const k = t / dur; ph += f0 * (1 + 0.55 * Math.sin(k * 2.6) - 0.5 * k * k + 0.03 * Math.sin(t * 60)) / sr;
      const s = (ph % 1) * 2 - 1; let o = 0;
      for (const f of res) { const v = s * 0.02 + f.a * f.x + f.b * f.y; f.y = f.x; f.x = v; o += v; }
      return clamp(o * 0.55, -0.8, 0.8) * Math.min(1, t * 60) * Math.min(1, (1 - k) * 5);
    });
  }

  #samples() {
    const N = () => Math.random() * 2 - 1, S = Math.sin, P = Math.PI * 2, E = Math.exp;
    let lp = 0; const low = (k) => (lp += (N() - lp) * k);
    this.plucks = {}; for (const m of new Set(Object.values(RIFF).flat())) this.plucks[m] = this.#pluck(m);
    this.s = {
      shot: this.#buf(0.17, (t) => Math.tanh((N() * E(-t * 70) * 1.1 + low(0.22) * E(-t * 32) * 2.4 + S(P * (105 - 230 * t) * t) * E(-t * 26) * 1.5) * 1.5) * 0.62),
      hit: this.#buf(0.13, (t) => (low(0.3) * 2 * E(-t * 45) + S(P * (240 - 900 * t) * t) * E(-t * 38)) * 0.7),
      dirt: this.#buf(0.16, (t) => low(0.13) * E(-t * 30) * 1.9),
      pop: this.#buf(0.1, (t) => S(P * (480 + 3600 * t) * t) * E(-t * 42) * 0.5),
      snap: this.#buf(0.22, (t) => (S(P * (900 - 2600 * t) * t) * E(-t * 22) + N() * E(-t * 60)) * 0.4),
      ding: this.#buf(0.9, (t) => (S(P * 1568 * t) + S(P * 2349 * t) * 0.5) * E(-t * 6) * 0.2),
      publish: this.#buf(0.6, (t) => Math.sign(S(P * (t < 0.22 ? 196 : 138) * t)) * E(-((t % 0.22) * 5)) * 0.2 * (1 - t / 0.6)),
      boom: this.#buf(0.8, (t) => Math.tanh((low(0.06) * 5 * E(-t * 6) + S(P * (70 - 45 * t) * t) * E(-t * 5)) * 1.5) * 0.75),
      radio: this.#buf(0.13, (t) => (S(P * 1240 * t) * 0.6 + N() * 0.35) * 0.16 * (t < 0.12 ? 1 : 0)),
      heart: this.#buf(0.5, (t) => (S(P * 52 * t) * E(-t * 16) + (t > 0.2 ? S(P * 46 * (t - 0.2)) * E(-(t - 0.2) * 18) * 0.8 : 0)) * 1.1),
      roar: this.#buf(1.6, (t) => Math.tanh((low(0.05) * 3 + S(P * (44 + 34 * t) * t)) * 2) * 0.42 * Math.min(1, t * 3) * (1 - t / 1.6)),
      jam: this.#buf(0.45, (t) => (N() * 0.35 * E(-t * 8) + S(P * 2100 * t) * E(-(t % 0.09) * 60) * 0.3) * (1 - t / 0.45)),
      bell: this.#buf(0.5, (t) => (S(P * 587.33 * t) + S(P * 1762 * t) * 0.35 * E(-t * 14) + S(P * 2349.3 * t) * 0.18 * E(-t * 20)) * E(-t * 9) * 0.34 * Math.min(1, t * 400)),
      whoosh: this.#buf(0.75, (t) => { const k = 0.05 + 0.5 * E(-((t - 0.16) ** 2) * 60); return low(k) * 1.5 * Math.min(1, t * 30) * E(-t * 3.4); }),
      whistle: this.#buf(0.95, (t) => S(P * (1750 * t - 620 * t * t)) * 0.16 * Math.min(1, t * 12) * Math.min(1, (0.95 - t) * 12)),
      boing: this.#buf(0.34, (t) => S(P * (150 * t + 420 * t * t) + 2.2 * S(P * 19 * t)) * E(-t * 7) * 0.6),
      glass: this.#buf(0.16, (t) => (S(P * 3850 * t) + S(P * 5320 * t) * 0.6) * E(-t * 40) * 0.12),
    };
    const A = [820, 1250], O = [520, 900], I = [420, 1900];
    this.yelps = [[330, 0.34, A], [420, 0.28, A], [260, 0.42, O], [510, 0.24, I], [230, 0.5, A], [380, 0.36, O]].map((a) => this.#yelp(...a));
  }

  #loops() {
    const c = this.ctx;
    let a = 0, b = 0;
    const rot = this.#buf(1, (t) => { const k = (t * 12) % 1; a += ((Math.random() * 2 - 1) - a) * 0.08; b += (a - b) * 0.3; return (b * 3.2 * (0.25 + Math.exp(-k * 5)) + Math.sin(Math.PI * 2 * 48 * t) * 0.22 * Math.exp(-k * 4)) * 0.8; });
    const src = c.createBufferSource(); src.buffer = rot; src.loop = true;
    this.rotor = c.createGain(); this.rotor.gain.value = 0.3; src.connect(this.rotor).connect(this.sfx); src.start();
    this.whirO = c.createOscillator(); this.whirO.type = 'sawtooth'; this.whirO.frequency.value = 60;
    this.whirG = c.createGain(); this.whirG.gain.value = 0;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7;
    this.whirO.connect(f).connect(this.whirG).connect(this.sfx); this.whirO.start();
  }

  whir(spin) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.whirO.frequency.setTargetAtTime(60 + spin * 390, t, 0.03); this.whirG.gain.setTargetAtTime(spin * 0.09, t, 0.03);
  }

  // gap: aynı ses için saniye cinsinden en kısa aralık; üst üste binmeyi önler.
  play(name, vol = 1, rate = 1, gap = 0, pan = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (t - (this.last[name] ?? -9) < gap) return;
    this.last[name] = t;
    this.#fire(name === 'yelp' ? pick(this.yelps) : this.s[name], t, vol, rate * rand(0.94, 1.06), this.sfx, pan);
  }

  // Kombo sesi: her vuruşta müziğin makamında (re hicaz) bir basamak çıkar.
  note(step, vol = 0.4, delay = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay, n = step < 16 ? step : 8 + step % 8;
    if (!delay) { if (t - (this.last.note ?? -9) < 0.045) return; this.last.note = t; }
    this.#fire(this.s.bell, t, vol, 2 ** ((HICAZ[n % 7] + 12 * Math.floor(n / 7)) / 12), this.sfx);
  }

  #fire(buffer, t, vol, rate, out, pan = 0) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p).connect(out); } else g.connect(out);
    s.start(t); return g;
  }

  // ---- müzik ----
  #schedule() {
    if (this.ctx.state !== 'running') return;
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.25) { this.#tick(this.step++, this.next); this.next += STEP; }
  }

  #osc(type, f, t, dur, vol, { cut = 800, q = 0.5, att = 0.02, rel = 0.1, det = 0, wet = 0, vib = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter();
    o.type = type; o.detune.value = det; l.type = 'lowpass'; l.frequency.value = cut; l.Q.value = q;
    if (vib) {
      o.frequency.setValueAtTime(f * 0.955, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
      const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.6;
      vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.011 * vib, t + Math.min(0.5, dur)); v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + dur + rel);
    } else o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setValueAtTime(vol, t + Math.max(att, dur)); g.gain.linearRampToValueAtTime(0, t + dur + rel);
    o.connect(l).connect(g).connect(this.music);
    if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.wet); }
    o.start(t); o.stop(t + dur + rel + 0.05);
  }

  #drum(t, vol, low) {
    const c = this.ctx;
    if (low) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(135, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g).connect(this.music); g.connect(this.wet); o.start(t); o.stop(t + 0.45);
      this.#fire(this.s.dirt, t, vol * 0.5, 1.4, this.music);
    } else this.#fire(this.s.hit, t, vol * 0.42, 2.1, this.music).connect(this.wet);
  }

  #tick(step, t) {
    const beat = step % 7, bar = Math.floor(step / 7), ch = CHORDS[bar % 8], part = Math.floor(bar / 8) % 3, L = this.level, root = ROOT[ch];
    const accent = beat === 0 || beat === 3 || beat === 5;
    if (L > 0 || accent) this.#fire(this.plucks[RIFF[ch][beat]], t + rand(0, 0.008), accent ? 0.5 : 0.32, 1, this.music).connect(this.wet);
    if (beat === 0) {
      for (const n of PAD[ch]) for (const d of [-7, 7]) this.#osc('sawtooth', hz(n), t, STEP * 6.6, L ? 0.026 : 0.02, { cut: L > 1 ? 1100 : 620, att: 0.35, rel: 0.6, det: d, wet: 0.5 });
      if (!L) this.#osc('sawtooth', hz(root), t, STEP * 6.5, 0.12, { cut: 190, att: 0.2, rel: 0.4 });
    }
    // Ezgi: menüde ilk turdan, oyunda ikinci turdan sonra girer
    if (part > 0 || !L) for (const [s, d, n] of LEAD[bar % 8]) if (s === beat) {
      const up = part === 2 && L ? 12 : 0;
      for (const det of [-5, 5]) this.#osc('sawtooth', hz(n + up - (L ? 0 : 12)), t, d * STEP * 0.92, up ? 0.042 : 0.06, { cut: 1700, q: 2.2, att: 0.07, rel: 0.16, det, wet: 0.9, vib: 1 });
    }
    if (L > 0) {
      if (accent) this.#osc('sawtooth', hz(root), t, STEP * (beat ? 1.6 : 2.6), 0.24, { cut: L > 1 ? 520 : 260, q: 3, rel: 0.05 });
      if (beat === 0 || beat === 3) this.#drum(t, beat ? 0.6 : 0.95, true);
      if (beat === 2 || beat === 5 || (bar % 4 === 3 && beat === 6)) this.#drum(t, 0.75, false);
      if (part === 2 && beat === 6) this.#drum(t, 0.5, true);
    }
    if (L > 1) {
      this.#drum(t, 0.42, false); this.#drum(t + STEP / 2, 0.3, false);
      this.#drum(t, 0.6, true);
      this.#osc('square', hz(root + 12), t, STEP * 0.4, 0.07, { cut: 900, q: 6, rel: 0.04 });
    }
  }
}
