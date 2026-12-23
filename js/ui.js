import { clamp, damp } from './util.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
export const num = (n) => Math.round(n).toLocaleString('tr-TR');

export class Ui {
  constructor() {
    this.layer = $('bubbles'); this.list = []; this.cache = {}; this.radioT = 0;
    this.W = innerWidth; this.H = innerHeight;
  }

  screen(name) { document.body.dataset.screen = name; }

  // Değer değişmediyse DOM'a dokunmaz.
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }

  bar(id, v) { const r = Math.round(v * 200) / 200; if (this.cache[id] !== r) { this.cache[id] = r; $(id).style.transform = `scaleX(${r})`; } }

  flag(id, cls, on) { const k = id + cls; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(cls, on); } }

  // Bir kerelik CSS animasyonunu yeniden başlatır.
  pulse(id, cls) { const e = $(id); e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }

  // Ezil, uza, otur. a: ezilme miktarı.
  bump(id, a, ms = 340) {
    if (this.calm) return;
    this.anim ??= {}; this.anim[id]?.cancel();
    this.anim[id] = $(id).animate([{ transform: `scale(${1 + a}, ${1 - a * 0.6})` }, { transform: `scale(${1 - a * 0.35}, ${1 + a * 0.6})`, offset: 0.3 }, { transform: `scale(${1 + a * 0.18}, ${1 - a * 0.14})`, offset: 0.62 }, { transform: 'none' }], { duration: ms, easing: 'ease-out' });
  }

  cross(x, y, heat, spread, hot) {
    const c = $('cross');
    c.style.transform = `translate(${x}px,${y}px)`;
    c.style.setProperty('--gap', `${(9 + spread * 16).toFixed(1)}px`);
    $('heatring').style.strokeDashoffset = (100 - heat * 100).toFixed(1);
    this.flag('cross', 'hot', hot);
  }

  bubble(kind, title, text, person, life) {
    const root = el('div', `bub ${kind}`), card = el('div', 'card'), line = el('i', 'line');
    if (title) card.append(el('b', '', title));
    card.append(el('p', '', text));
    let fill = null;
    if (kind !== 'last' && kind !== 'real') { const track = el('span', 'track'); fill = el('u'); track.append(fill); card.append(track); }
    root.append(line, card); this.layer.append(root);
    const b = { kind, root, card, line, fill, person, life, t: 0, w: card.offsetWidth, h: card.offsetHeight, x: 0, y: 0, fresh: true, state: 'on', p: null };
    this.list.push(b);
    return b;
  }

  // sonuç: 'cut' cümlesi yarıda kaldı, 'out' süresi doldu, 'drop' sessizce kapandı
  end(b, how, stamp) {
    if (b.state !== 'on') return;
    b.state = how; b.t = 0; b.root.classList.add(how);
    if (stamp) b.card.append(el('em', '', stamp));
    b.gone = how === 'drop' ? 0.2 : 0.75;
  }

  clear() { for (const b of this.list) b.root.remove(); this.list = []; }

  // head(b): baloncuğun bağlı olduğu ekran noktası {x,y,front}
  layout(dt, head) {
    const placed = [], W = this.W, H = this.H, top = W < 640 ? 122 : 74, m = 10;
    const on = this.list.filter((b) => b.state === 'on' && b.kind !== 'last');
    for (const b of on) { b.s = head(b); b.k = b.s.scale; if (b.kind === 'real') b.root.hidden = b.s.x < 0 || b.s.x > W || b.s.y > H - 90; }
    on.sort((a, b) => b.s.y - a.s.y);
    for (const b of on) {
      if (b.root.hidden) continue;
      const w = b.w * b.k, h = b.h * b.k;
      let x = clamp(b.s.x, m + w / 2, W - m - w / 2), y = clamp(b.s.y - 16, top + h, H - 120);
      for (let n = 0; n < 7; n++) {
        const o = placed.find((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 5 && y > q.y - q.h - 5 && y - h < q.y + 5);
        if (!o) break;
        y = o.y - o.h - 6;
        if (y - h < top) { y = clamp(b.s.y - 16, top + h, H - 120); x = clamp(o.x + (x >= o.x ? 1 : -1) * ((o.w + w) / 2 + 7), m + w / 2, W - m - w / 2); }
      }
      placed.push({ x, y, w, h });
      if (b.fresh) { b.x = x; b.y = y; b.fresh = false; } else { b.x = damp(b.x, x, 11, dt); b.y = damp(b.y, y, 11, dt); }
      b.root.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) scale(${b.k.toFixed(3)})`;
      const dx = (b.s.x - b.x) / b.k, dy = (b.s.y - b.y) / b.k;
      b.line.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${Math.hypot(dx, dy).toFixed(1)})`;
    }
    for (const b of this.list) if (b.kind === 'last') {
      b.t += dt; b.p.y += dt * 1.6; const s = head(b);
      b.root.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) scale(${s.scale.toFixed(3)})`;
      if (b.t > b.life) this.end(b, 'drop');
    }
  }

  radio(who, text) {
    $('who').textContent = who; $('say').textContent = text;
    $('radio').classList.toggle('usta', who !== 'Pilot'); this.pulse('radio', 'show'); this.radioT = 3.2;
  }

  banner(big, small) { $('bigline').textContent = big; $('subline').textContent = small; this.pulse('banner', 'show'); }

  toast(text) {
    const t = el('div', 'toast', text); $('toasts').prepend(t);
    while ($('toasts').children.length > 3) $('toasts').lastChild.remove();
    setTimeout(() => t.remove(), 2600);
  }

  update(dt) {
    this.list = this.list.filter((b) => { if (b.state === 'on' || (b.gone -= dt) > 0) return true; b.root.remove(); return false; });
    if (this.radioT > 0 && (this.radioT -= dt) <= 0) $('radio').classList.remove('show');
  }
}
