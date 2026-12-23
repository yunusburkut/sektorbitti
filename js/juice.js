import { clamp, rand } from './util.js';
import { FONT } from './world.js';

const TINT = ['#ffd24a', '#ff9f2e', '#ff6a3d', '#ff4f9a', '#c06bff', '#4fd0ff', '#8dffb4'];
const MAX_STARS = 260, MAX_POPS = 26;

// Uçan puanlar, yıldızlar ve kombo sözleri: hepsi tek 2D canvas'ta, oyun zamanıyla ilerler.
export class Juice {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.pops = []; this.stars = []; this.word = this.next = null; this.hold = 0; this.dirty = false; this.onArrive = null;
    this.sprites = TINT.map((c) => this.#star(c));
    this.rays = TINT.map((c) => this.#ray(c));
  }

  static tint(tier) { return TINT[clamp(tier, 0, TINT.length - 1)]; }

  resize(w, h, ratio) { this.W = w; this.H = h; this.r = Math.min(ratio, 1.5); this.cv.width = Math.round(w * this.r); this.cv.height = Math.round(h * this.r); }

  #sprite(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size / 2); return c; }

  #star(color) {
    return this.#sprite(64, (g, r) => {
      const a = g.createRadialGradient(r, r, 0, r, r, r);
      a.addColorStop(0, '#fff'); a.addColorStop(0.18, color); a.addColorStop(1, 'transparent');
      g.globalAlpha = 0.55; g.fillStyle = a; g.fillRect(0, 0, 64, 64); g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.beginPath();
      for (let i = 0; i < 8; i++) { const k = i % 2 ? 5 : 27, t = i / 8 * Math.PI * 2; g.lineTo(r + Math.cos(t) * k, r + Math.sin(t) * k); }
      g.fill();
    });
  }

  #ray(color) {
    return this.#sprite(512, (g, r) => {
      const a = g.createRadialGradient(r, r, 20, r, r, r);
      a.addColorStop(0, color); a.addColorStop(1, 'transparent'); g.fillStyle = a;
      for (let i = 0; i < 14; i++) { const t = i / 14 * Math.PI * 2; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r, t, t + 0.21); g.fill(); }
    });
  }

  clear() { this.pops.length = this.stars.length = 0; this.word = this.next = null; }

  // Vurulan yerde patlar, kısa süre durur, sonra puan sayacına uçar.
  pop(x, y, text, tier, size) {
    if (this.pops.length >= MAX_POPS) this.pops.shift();
    this.pops.push({ x: clamp(x, 60, this.W - 60), y: clamp(y, 120, this.H - 100), text, tier: clamp(tier, 0, 6), size, t: 0, tilt: rand(-0.14, 0.14), side: rand(-90, 90) });
  }

  burst(x, y, n, tier, power = 260) {
    for (let i = 0; i < n && this.stars.length < MAX_STARS; i++) {
      const a = rand(0, 6.28), v = power * rand(0.3, 1.2);
      this.stars.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35, s: rand(12, 34), tier: clamp(tier + (i % 3 === 0 ? 1 : 0), 0, 6), t: 0, life: rand(0.45, 1), r: rand(0, 6), w: rand(-6, 6) });
    }
  }

  // Dalga yazısı ekrandayken (hold) söz sırada bekler, üst üste binmez.
  praise(text, tier, onShow) { this.next = { text, tier: clamp(tier, 0, 6), t: 0, life: 1.15, onShow }; }

  #show({ tier }) {
    this.burst(this.W / 2, this.H * 0.27, 26 + tier * 6, tier, 420 + tier * 40);
  }

  // Ezil, uza, otur: 0'da küçük, tepe noktasında dikey uzama, sonra yatay ezilme.
  static bounce(t) {
    if (t <= 0) return [0, 0];
    const k = Math.exp(-7.5 * t), o = Math.cos(t * 21) * k;
    return [1 - o * 0.9 + k * 0.25 * Math.sin(t * 30), 1 - o * 0.9 - k * 0.45 * Math.sin(t * 30)];
  }

  update(dt) {
    const g = this.g;
    if (this.dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false; }
    this.hold -= dt;
    if (this.next && this.hold <= 0) { this.word = this.next; this.next = null; this.#show(this.word); this.word.onShow?.(); }
    if (!this.pops.length && !this.stars.length && !this.word) return;
    this.dirty = true;
    const R = this.r, at = (x, y, sx, sy, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot); g.setTransform(R * c * sx, R * s * sx, -R * s * sy, R * c * sy, R * x, R * y); };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';

    const w = this.word;
    if (w) {
      w.t += dt;
      const out = clamp((w.t - w.life + 0.25) / 0.25, 0, 1), size = Math.min(124, this.W * 0.145), y = this.H * (this.W > 640 ? 0.27 : 0.335); // dar ekranda kombo sayacının altında
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.62 * (1 - out) * clamp(w.t * 8, 0, 1);
      const rs = (size / 124) * (1.15 + w.t * 0.35);
      at(this.W / 2, y, rs, rs * 0.72, w.t * 0.9); g.drawImage(this.rays[w.tier], -256, -256);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 - out * out;
      g.font = `800 ${size}px ${FONT}`;
      const wide = [...w.text].map((c) => g.measureText(c).width), total = wide.reduce((a, b) => a + b, 0), fit = Math.min(1, (this.W - 24) / total);
      let x = this.W / 2 - total * fit / 2;
      const fill = g.createLinearGradient(0, -size * 0.45, 0, size * 0.4); fill.addColorStop(0, '#fff'); fill.addColorStop(0.45, '#fff3b8'); fill.addColorStop(1, TINT[w.tier]);
      [...w.text].forEach((c, i) => {
        const [sx, sy] = Juice.bounce(w.t - i * 0.028), wd = wide[i] * fit;
        if (sx > 0) {
          at(x + wd / 2, y - out * 60 + Math.sin(w.t * 9 + i * 0.6) * 4, sx * fit, sy * fit, Math.sin(w.t * 7 + i) * 0.03);
          g.lineWidth = size * 0.17; g.strokeStyle = '#3a0f1c'; g.strokeText(c, 0, size * 0.05); g.lineWidth = size * 0.05; g.strokeStyle = TINT[w.tier]; g.strokeText(c, 0, 0);
          g.fillStyle = fill; g.fillText(c, 0, 0);
        }
        x += wd;
      });
      if (w.t > w.life) this.word = null;
    }

    g.globalCompositeOperation = 'lighter';
    this.stars = this.stars.filter((s) => {
      if ((s.t += dt) > s.life) return false;
      const k = s.t / s.life, d = 1 - 2.4 * dt;
      s.vx *= d; s.vy = s.vy * d + 420 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const sz = s.s * Math.sin(Math.min(1, k * 1.2 + 0.15) * Math.PI) / 32;
      g.globalAlpha = 1; at(s.x, s.y, sz, sz, s.r + s.w * s.t); g.drawImage(this.sprites[s.tier], -32, -32);
      return true;
    });

    g.globalCompositeOperation = 'source-over';
    const HOLD = 0.42, FLY = 0.3, tx = 70, ty = 34;
    this.pops = this.pops.filter((p) => {
      p.t += dt;
      const f = clamp((p.t - HOLD) / FLY, 0, 1), e = f * f * f, [sx, sy] = Juice.bounce(p.t);
      if (f >= 1) { this.onArrive?.(p); return false; }
      const y0 = p.y - 34 * (1 - Math.exp(-p.t * 7)), arc = Math.sin(f * Math.PI) * p.side;
      const x = p.x + (tx - p.x) * e + arc, y = y0 + (ty - y0) * e, st = 1 + e * 0.5;
      g.globalAlpha = 1; at(x, y, sx * (1 - e * 0.45) / Math.sqrt(st), sy * (1 - e * 0.45) * st, p.tilt * (1 - e));
      g.font = `800 ${p.size}px ${FONT}`; g.lineWidth = p.size * 0.2; g.strokeStyle = '#3a0f1c'; g.strokeText(p.text, 0, 0);
      g.fillStyle = p.t < 0.07 ? '#fff' : TINT[p.tier]; g.fillText(p.text, 0, 0);
      return true;
    });
    g.globalAlpha = 1;
  }
}
