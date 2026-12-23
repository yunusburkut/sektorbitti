import * as THREE from 'three';
import { merge, box, cyl, ico, instanced, rand, pick, stepBody, clamp } from './util.js';
import { groundY, STAGE, LONE } from './world.js';

const MAX = 240;
const HIP = 0.72, SHOULDER = 1.3, NECK = 1.36, TALL = 1.95;
const SKIN = [0xf0c39c, 0xe0a87c, 0xc98a5e, 0xf5d0ae, 0xa86d47];
const HOODIE = [0xe4572e, 0x2f8f8b, 0xf2b134, 0xf4ead5, 0x5b6ee1, 0xc23b53, 0x7fae5a, 0xff8f6b, 0x8a5fb0];
const PANTS = [0x32405c, 0x26252b, 0x5a4a3e, 0x4b5a6a];
const HAIR = [0x231a17, 0x4a2e1f, 0x7a4a26, 0xc08b45, 0x161417, 0xd6603a];
const C = (h) => new THREE.Color(h), FLASH = new THREE.Color(5, 4.4, 3.4);

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _b = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0), _u = new THREE.Vector3(), _h = new THREE.Vector3();

// Ez ve uzat: d yönünde s kat uzar, hacim korunsun diye diğer iki eksende 1/√s kat daralır.
const along = (m, d, s) => { const a = 1 / Math.sqrt(s), k = s - a; return m.set(a + k * d.x * d.x, k * d.x * d.y, k * d.x * d.z, 0, k * d.x * d.y, a + k * d.y * d.y, k * d.y * d.z, 0, k * d.x * d.z, k * d.y * d.z, a + k * d.z * d.z, 0, 0, 0, 0, 1); };
const spring = (p, to, dt) => { p.sqv += ((to - p.sq) * 420 - p.sqv * 15) * dt; p.sq = clamp(p.sq + p.sqv * dt, 0.45, 1.7); };

export class Crowd {
  constructor(scene, world) {
    this.world = world;
    const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const o = { cast: true, color: true };
    const torso = merge([
      { g: cyl(0.3, 0.27, 0.6, 7), p: [0, 0.32, 0], s: [1, 1, 0.72] },
      { g: cyl(0.2, 0.3, 0.12, 7), c: 0xdadada, p: [0, 0.64, 0], s: [1, 1, 0.8] },
      { g: box(0.16, 0.2, 0.03), c: 0xffffff, p: [0.04, 0.34, 0.215] },
    ]);
    const head = merge([{ g: ico(0.32, 1), p: [0, 0.3, 0], s: [0.95, 1.05, 0.95] }, { g: box(0.09, 0.09, 0.1), c: 0xe8e0dc, p: [0, 0.26, 0.31] }]);
    const hairA = merge([{ g: new THREE.SphereGeometry(0.345, 8, 5, 0, 7, 0, 1.55), p: [0, 0.34, -0.03] }, { g: box(0.5, 0.1, 0.14), p: [0, 0.5, 0.24], r: [0.3, 0, 0] }]);
    const hairB = merge([{ g: ico(0.4, 1), p: [0, 0.42, -0.1], s: [1, 0.85, 0.95] }, { g: ico(0.17, 0), p: [0, 0.8, -0.16] }]);
    const eyes = merge([{ g: box(0.07, 0.1, 0.04), c: 0x17131a, p: [-0.12, 0.34, 0.3] }, { g: box(0.07, 0.1, 0.04), c: 0x17131a, p: [0.12, 0.34, 0.3] }, { g: box(0.16, 0.04, 0.04), c: 0x7a2c24, p: [0, 0.15, 0.29] }]);
    const glasses = merge([
      { g: box(0.24, 0.17, 0.06), c: 0x17131a, p: [-0.15, 0.34, 0.31] }, { g: box(0.24, 0.17, 0.06), c: 0x17131a, p: [0.15, 0.34, 0.31] }, { g: box(0.1, 0.04, 0.05), c: 0x17131a, p: [0, 0.36, 0.32] },
      { g: box(0.17, 0.1, 0.02), c: 0xbfe6ea, p: [-0.15, 0.34, 0.345] }, { g: box(0.17, 0.1, 0.02), c: 0xbfe6ea, p: [0.15, 0.34, 0.345] },
    ]);
    const leg = merge([{ g: box(0.21, 0.62, 0.23), p: [0, -0.31, 0] }, { g: box(0.23, 0.13, 0.36), c: 0x555555, p: [0, -0.66, 0.05] }]);
    const arm = merge([{ g: box(0.16, 0.5, 0.17), c: 0xe6e6e6, p: [0, -0.24, 0] }, { g: box(0.13, 0.15, 0.14), c: 0xffffff, p: [0, -0.56, 0] }]);
    const lap = merge([{ g: box(0.92, 0.6, 0.05), c: 0x55545c, p: [0, 0.3, 0] }, { g: box(0.92, 0.05, 0.56), c: 0x74727b, p: [0, 0, 0.28] }]);
    const lapS = merge([{ g: box(0.82, 0.5, 0.02), p: [0, 0.31, 0.035] }]);
    this.m = {
      torso: instanced(scene, torso, mat(), MAX, o), head: instanced(scene, head, mat(), MAX, o),
      hairA: instanced(scene, hairA, mat(), MAX, o), hairB: instanced(scene, hairB, mat(), MAX, o),
      eyes: instanced(scene, eyes, mat(), MAX), glasses: instanced(scene, glasses, mat(), MAX),
      leg: instanced(scene, leg, mat(), MAX * 2, o), arm: instanced(scene, arm, mat(), MAX * 2, o),
      lap: instanced(scene, lap, mat(), MAX, { cast: true }),
      lapS: instanced(scene, lapS, new THREE.MeshBasicMaterial(), MAX, { color: true }),
    };
    this.people = [];
    for (let i = 0; i < MAX; i++) {
      this.people.push({
        i, state: 'gone', kind: 'vibe', pos: new THREE.Vector3(), tx: 0, tz: 0, q: new THREE.Quaternion(),
        pc: new THREE.Vector3(), body: { p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion() },
        pieces: Array.from({ length: 7 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, rest: false })),
        color: new THREE.Color(),
      });
    }
    this.time = 0; this.alive = 0; this.panic = 0;
    this.onDissolve = null;
  }

  // Boş yer yoksa en eski cesedin yerini kullanır.
  #slot() {
    let old = null;
    for (const p of this.people) {
      if (p.state === 'gone') return p;
      if (p.state === 'dead' && (!old || p.deadT > old.deadT)) old = p;
    }
    return old;
  }

  #randomSpot(p) {
    if (p.stage) { p.tx = rand(-8, 8); p.tz = rand(-24.5, -20.3); return; }
    p.tx = rand(-22, 22); p.tz = rand(-17, 17);
  }

  spawn(kind = 'vibe', { edge = true, stage = false } = {}) {
    const p = this.#slot();
    if (!p) return null;
    Object.assign(p, {
      kind, state: 'walk', stage, deadT: 0, t: rand(0, 3), phase: rand(0, 6), hop: 0, broken: false, talk: false, stagger: 0, fear: 0, sq: 1, sqv: 0, flash: 0,
      scale: rand(1.2, 1.4), hp: 2, speed: rand(1.4, 2.2), yaw: rand(-3, 3), flail: rand(0, 6), typing: false,
      laptop: Math.random() < 0.4, afro: Math.random() < 0.38, specs: Math.random() < 0.35,
    });
    let top = pick(HOODIE), pants = pick(PANTS), hair = pick(HAIR);
    if (kind === 'know') { top = pick([0x2b2a31, 0x35506e, 0x3d3b40]); hair = pick([0xb9b6b2, 0xe6e1da, 0x7d7873]); p.specs = true; p.laptop = false; p.afro = false; p.scale = rand(1.34, 1.46); p.hp = 3; }
    if (kind === 'guru') { top = 0x7b2fbe; pants = 0xf4ead5; hair = 0x161417; p.scale = 1.75; p.hp = 9; p.laptop = false; p.afro = false; p.specs = false; }
    if (kind === 'boss') { top = 0x17151a; pants = 0x2f4a78; hair = 0xe6e1da; p.scale = 4; p.speed = 2.1; p.laptop = true; p.afro = false; p.specs = true; }
    if (kind === 'usta') { top = 0x3f5a44; pants = 0x26252b; hair = 0x8d8781; p.scale = 1.35; p.laptop = false; p.specs = true; p.afro = false; p.state = 'usta'; p.pos.set(LONE.x, 0, LONE.z + 1.15); p.yaw = Math.PI; }
    p.color.set(top);
    if (kind !== 'usta') {
      this.#randomSpot(p);
      if (kind === 'boss') p.pos.set(0, STAGE.y, -23);
      else if (edge && !stage) {
        const g = Math.random();
        if (g < 0.4) p.pos.set(-34, 0, rand(-15, 16)); else if (g < 0.8) p.pos.set(34, 0, rand(-15, 16)); else p.pos.set(rand(-20, 20), 0, 25);
        p.speed += 1.5;
      } else p.pos.set(p.tx, 0, p.tz);
      p.pos.y = groundY(p.pos.x, p.pos.z);
    }
    const set = (mesh, i, c) => { c.toArray(mesh.instanceColor.array, i * 3); mesh.instanceColor.needsUpdate = true; };
    const M = this.m, ct = C(top), ch = C(hair), cp = C(pants);
    set(M.torso, p.i, ct); set(M.head, p.i, C(pick(SKIN))); set(M.hairA, p.i, ch); set(M.hairB, p.i, ch);
    for (const k of [0, 1]) { set(M.arm, p.i * 2 + k, ct); set(M.leg, p.i * 2 + k, cp); }
    set(M.lapS, p.i, C(pick([0x7fe0d8, 0xffc06b, 0xff8d72, 0xe9e2ff])).multiplyScalar(1.7));
    return p;
  }

  clear() { for (const p of this.people) if (p.state !== 'gone') { p.state = 'gone'; this.#hide(p); } }

  headOf(p, out) { return out.set(p.pos.x, p.pos.y + p.hop + (TALL + 0.35) * p.scale, p.pos.z); }

  isTarget(p) { return p.state !== 'gone' && p.state !== 'dead' && p.kind !== 'usta'; }

  // Işına değen canlılar, yakından uzağa.
  raycast(o, d, maxT, assist) {
    const hits = [], a = d.x * d.x + d.z * d.z;
    for (const p of this.people) {
      if (p.state === 'gone' || p.state === 'dead') continue;
      const dx = p.pos.x - o.x, dz = p.pos.z - o.z, t = (dx * d.x + dz * d.z) / a;
      if (t < 0 || t > maxT + 2) continue;
      const r = 0.42 * p.scale + assist, ex = o.x + d.x * t - p.pos.x, ez = o.z + d.z * t - p.pos.z;
      if (ex * ex + ez * ez > r * r) continue;
      const y = o.y + d.y * t - p.pos.y - p.hop;
      if (y < -0.35 || y > (TALL + 0.1) * p.scale + 0.25) continue;
      hits.push({ p, t, y });
    }
    return hits.sort((x, y) => x.t - y.t);
  }

  near(pt, radius) {
    return this.people.filter((p) => this.isTarget(p) && (p.pos.x - pt.x) ** 2 + (p.pos.z - pt.z) ** 2 < (radius + 0.3 * p.scale) ** 2);
  }

  scare(pt, radius) {
    for (const p of this.people) {
      if (!this.isTarget(p) || p.kind === 'boss' || p.talk) continue;
      const dx = p.pos.x - pt.x, dz = p.pos.z - pt.z, d2 = dx * dx + dz * dz;
      if (d2 > radius * radius) continue;
      const d = Math.sqrt(d2) || 1;
      p.fear = rand(2, 4.5);
      if (p.state !== 'panic' || Math.random() < 0.1) {
        if (p.state !== 'panic') p.sqv = 7; // irkilme: önce uzar, sonra kaçar
        p.state = 'panic';
        p.tx = clamp(p.pos.x + dx / d * rand(8, 16) + rand(-5, 5), -24, 24);
        p.tz = clamp(p.pos.z + dz / d * rand(8, 16) + rand(-5, 5), p.stage ? -26 : -17, 18);
      }
    }
  }

  // Vurulma anı: gövde parlar ve ezilir, yay onu geri fırlatır.
  hit(p, squash) { p.flash = 0.07; this.#tint(p, FLASH); p.sqv = -squash; }

  #tint(p, c) {
    const { torso, arm } = this.m;
    c.toArray(torso.instanceColor.array, p.i * 3); c.toArray(arm.instanceColor.array, p.i * 6); c.toArray(arm.instanceColor.array, p.i * 6 + 3);
    torso.instanceColor.needsUpdate = arm.instanceColor.needsUpdate = true;
  }

  kill(p, dir, power, shatter) {
    this.hit(p, 0); p.sq = 0.5;
    p.state = 'dead'; p.deadT = 0; p.talk = false; p.broken = shatter; p.rest = false; p.fade = rand(5, 8);
    const s = p.scale;
    if (!shatter) {
      const b = p.body;
      b.p.set(p.pos.x, p.pos.y + p.hop + s, p.pos.z);
      b.q.setFromAxisAngle(_up, p.yaw);
      b.v.set(dir.x * power + rand(-1.5, 1.5), rand(3.5, 6.5) + Math.max(0, power - 8) * 0.8, dir.z * power + rand(-1.5, 1.5));
      b.w.set(dir.z, 0, -dir.x).multiplyScalar(rand(3, 8)).add(_u.set(rand(-2, 2), rand(-4, 4), rand(-2, 2)));
      return;
    }
    const M = this.m, list = [[M.torso, p.i], [M.head, p.i], [M.leg, p.i * 2], [M.leg, p.i * 2 + 1], [M.arm, p.i * 2], [M.arm, p.i * 2 + 1], [M.lap, p.i]];
    list.forEach(([mesh, i], k) => {
      const c = p.pieces[k];
      _m.fromArray(mesh.instanceMatrix.array, i * 16).decompose(c.p, c.q, _s);
      c.s = _s.x && s; c.rest = false;
      c.v.set(dir.x * power * rand(0.4, 1.1) + rand(-4, 4), rand(5, 12), dir.z * power * rand(0.4, 1.1) + rand(-4, 4));
      c.w.set(rand(-14, 14), rand(-14, 14), rand(-14, 14));
    });
  }

  #hide(p) {
    const M = this.m;
    for (const k of ['torso', 'head', 'hairA', 'hairB', 'eyes', 'glasses', 'lap', 'lapS']) M[k].instanceMatrix.array.fill(0, p.i * 16, p.i * 16 + 16);
    for (const k of ['leg', 'arm']) M[k].instanceMatrix.array.fill(0, p.i * 32, p.i * 32 + 32);
  }

  #put(mesh, i, mat, on = true) {
    if (on) mat.toArray(mesh.instanceMatrix.array, i * 16); else mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16);
  }

  #local(x, y, z, rx, ry = 0, rz = 0, s = 1) {
    _l.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), s === 1 ? _one : _s.set(s, s, s));
    return _m.multiplyMatrices(_b, _l);
  }

  // Tüm uzuvları tek gövde matrisinden (_b) türetir.
  #pose(p, a) {
    const M = this.m, i = p.i;
    this.#put(M.torso, i, this.#local(0, HIP, 0, a.lean));
    this.#put(M.head, i, this.#local(0, NECK, a.lean * 0.6, a.nod, a.turn));
    this.#put(M.hairA, i, _m, !p.afro); this.#put(M.hairB, i, _m, p.afro);
    this.#put(M.eyes, i, _m, !p.specs); this.#put(M.glasses, i, _m, p.specs);
    this.#put(M.leg, i * 2, this.#local(-0.14, HIP, 0, a.legL));
    this.#put(M.leg, i * 2 + 1, this.#local(0.14, HIP, 0, a.legR));
    this.#put(M.arm, i * 2, this.#local(-0.38, SHOULDER, a.lean * 0.5, a.armL, 0, a.splay * -1));
    this.#put(M.arm, i * 2 + 1, this.#local(0.38, SHOULDER, a.lean * 0.5, a.armR, 0, a.splay));
    const lap = p.laptop || (p.talk && p.kind === 'vibe');
    if (lap && a.lapUp) this.#local(0, 1.82, 0.42, -0.5, 0, 0, 1.15);
    else if (lap) this.#local(0, 1.02, 0.62, 0.15, Math.PI);
    this.#put(M.lap, i, _m, lap); this.#put(M.lapS, i, _m, lap);
  }

  update(dt, heli, separate = true) {
    this.time += dt;
    const t = this.time, a = { lean: 0, nod: 0, turn: 0, legL: 0, legR: 0, armL: 0, armR: 0, splay: 0.08, lapUp: false };
    let alive = 0;
    if (separate) this.#separate();
    for (const p of this.people) {
      if (p.state === 'gone') continue;
      if (p.flash > 0 && (p.flash -= dt) <= 0) this.#tint(p, p.color);
      if (p.state === 'dead') { this.#dead(p, dt, a); continue; }
      if (p.kind !== 'usta') alive++;
      p.t -= dt; p.stagger = Math.max(0, p.stagger - dt * 4);
      a.nod = a.turn = a.lean = a.legL = a.legR = 0; a.splay = 0.08; a.lapUp = false; p.hop = 0;

      const toHeli = Math.atan2(heli.x - p.pos.x, heli.z - p.pos.z);
      let want = p.yaw, sp = 0, tall = 1;
      if (p.state === 'usta') {
        a.legL = a.legR = -1.5; a.armL = -1.15 + Math.sin(t * 17) * 0.06; a.armR = -1.15 + Math.cos(t * 19) * 0.06; a.nod = 0.25; p.hop = -0.35;
      } else if (p.talk && p.kind !== 'boss') {
        want = toHeli; a.nod = -0.35;
        if (p.kind === 'vibe') { p.hop = Math.abs(Math.sin(t * 7 + p.phase)) * 0.3; tall = 0.78 + p.hop * 1.5; a.armL = a.armR = -2.75; a.lapUp = true; }
        else if (p.kind === 'know') { a.armL = -0.9; a.splay = -0.35; a.armR = -2.5 + Math.sin(t * 9 + p.phase) * 0.3; a.turn = Math.sin(t * 5) * 0.25; a.lean = -0.1; }
        else { a.armL = -1.7 + Math.sin(t * 5) * 0.5; a.armR = -1.7 - Math.sin(t * 5) * 0.5; a.splay = 0.6; }
      } else if (p.state === 'idle') {
        a.lean = Math.sin(t * 1.5 + p.phase) * 0.03;
        if (p.kind === 'know') { a.armL = a.armR = -1.15; a.splay = -0.7; a.turn = Math.sin(t * 2 + p.phase) * 0.45; }
        else if (p.laptop) { a.armL = -1.25 + Math.sin(t * 15 + p.phase) * 0.08; a.armR = -1.25 - Math.sin(t * 15 + p.phase) * 0.08; a.nod = 0.3; }
        else if (p.stage) { p.hop = Math.abs(Math.sin(t * 6 + p.phase)) * 0.2; a.armL = a.armR = -2.6 + Math.sin(t * 6 + p.phase) * 0.4; }
        else { a.armR = -0.8 + Math.sin(t * 4 + p.phase) * 0.5; a.armL = Math.sin(t * 3 + p.phase) * 0.15; a.turn = Math.sin(t + p.phase) * 0.4; }
        if (p.t < 0) { p.state = 'walk'; this.#randomSpot(p); }
      } else {
        const run = p.state === 'panic', dx = p.tx - p.pos.x, dz = p.tz - p.pos.z, d = Math.hypot(dx, dz);
        sp = run ? 6.2 : p.speed;
        if (d < 0.7) {
          if (run) { p.tx = rand(-23, 23); p.tz = p.stage ? rand(-25, -20.5) : rand(-17, 18); }
          else if (p.kind === 'boss') this.#randomSpot(p);
          else { p.state = 'idle'; p.t = rand(2, 7); p.speed = rand(1.4, 2.2); }
          sp = 0;
        } else {
          p.pos.x += dx / d * sp * dt; p.pos.z += dz / d * sp * dt; want = Math.atan2(dx, dz);
        }
        if (run) { p.fear -= dt; if (p.fear < 0) { p.state = 'walk'; this.#randomSpot(p); } }
        p.phase += dt * (run ? 15 : 4.2 * sp / (p.kind === 'boss' ? 2.6 : 1.5));
        const sw = Math.sin(p.phase);
        a.legL = sw * (run ? 1.05 : 0.6); a.legR = -a.legL;
        if (run) { a.lean = 0.25; a.armL = -2.7 + Math.cos(p.phase) * 0.5; a.armR = -2.7 - Math.cos(p.phase) * 0.5; a.splay = 0.3; p.hop = Math.abs(sw) * 0.2; tall = 0.88 + p.hop * 1.3; }
        else if (p.laptop) { a.armL = a.armR = -1.2; }
        else { a.armL = -sw * 0.6; a.armR = sw * 0.6; }
        if (p.kind === 'boss' && p.talk) { a.armL = -2.7 + Math.sin(t * 4) * 0.2; a.armR = a.armL; a.lapUp = true; }
        this.world.avoid(p.pos, 0.35 * p.scale);
      }
      const g = groundY(p.pos.x, p.pos.z);
      p.pos.y += (g - p.pos.y) * Math.min(1, dt * 12);
      let dy = want - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      p.yaw += dy * Math.min(1, dt * 9);
      a.lean -= p.stagger * 0.5;
      spring(p, tall, dt);
      const thin = p.scale / Math.sqrt(p.sq);
      _b.compose(_p.set(p.pos.x, p.pos.y + p.hop, p.pos.z), p.q.setFromAxisAngle(_up, p.yaw), _s.set(thin, p.scale * p.sq, thin));
      this.#pose(p, a);
    }
    this.alive = alive;
    for (const k in this.m) this.m[k].instanceMatrix.needsUpdate = true;
  }

  #dead(p, dt, a) {
    p.deadT += dt;
    const s = p.scale, sink = Math.max(0, p.deadT - p.fade);
    if (sink > 0.6) { this.onDissolve?.(p); p.state = 'gone'; this.#hide(p); return; }
    const k = 1 - sink / 0.6;
    if (p.broken) {
      const M = this.m, lists = [[M.torso, p.i], [M.head, p.i], [M.leg, p.i * 2], [M.leg, p.i * 2 + 1], [M.arm, p.i * 2], [M.arm, p.i * 2 + 1], [M.lap, p.i]];
      lists.forEach(([mesh, i], n) => {
        const c = p.pieces[n];
        if (!c.s) return;
        if (!c.rest) c.rest = stepBody(c, dt, groundY(c.p.x, c.p.z), 0.16 * s, 0.42);
        _m.compose(c.p, c.q, _s.setScalar(c.s * k)).toArray(mesh.instanceMatrix.array, i * 16);
        if (n === 1) { this.#put(M.hairA, p.i, _m, !p.afro); this.#put(M.hairB, p.i, _m, p.afro); this.#put(M.eyes, p.i, _m, !p.specs); this.#put(M.glasses, p.i, _m, p.specs); }
        if (n === 6) this.#put(M.lapS, p.i, _m);
      });
      return;
    }
    const b = p.body, fall = b.v.y;
    if (!p.rest) p.rest = stepBody(b, dt, groundY(b.p.x, b.p.z), 0.3 * s, 0.3);
    else {
      // Yere yatana kadar en yakın yatay duruşa döner.
      _u.set(0, 1, 0).applyQuaternion(b.q); _h.set(_u.x, 0, _u.z);
      if (_h.lengthSq() < 0.001) _h.set(1, 0, 0);
      _q.setFromUnitVectors(_u, _h.normalize()).multiply(b.q);
      b.q.slerp(_q, Math.min(1, dt * 9));
    }
    // Uçarken hız yönünde uzar, yere çarpınca yassılır.
    if (fall < -2 && b.v.y >= 0) { p.sq = clamp(1 + fall * 0.06, 0.45, 0.85); p.sqv = 0; }
    const speed = p.rest ? 0 : b.v.length();
    spring(p, 1 + Math.min(0.55, speed * 0.045), dt);
    if (speed > 1.5 && p.sq > 1) _h.copy(b.v).divideScalar(speed); else _h.copy(_up);
    const f = p.rest ? 0.25 : 1, w = p.deadT * 13 + p.flail;
    a.lean = a.nod = a.turn = 0; a.splay = 0.5; a.lapUp = false;
    a.legL = Math.sin(w) * 0.7 * f; a.legR = Math.cos(w * 0.9) * 0.7 * f; a.armL = -1.6 + Math.sin(w * 1.1) * 1.2 * f; a.armR = -1.4 + Math.cos(w) * 1.2 * f;
    along(_b, _h, p.sq).multiply(_l.compose(_p.set(0, 0, 0), b.q, _s.setScalar(s * k))).multiply(_l.makeTranslation(0, -1, 0)).premultiply(_l.makeTranslation(b.p.x, b.p.y, b.p.z));
    const had = p.laptop; p.laptop = false; this.#pose(p, a); p.laptop = had;
  }

  // İç içe geçmeyi önler. 240 kişide kare başına en çok ~28 bin mesafe kontrolü.
  #separate() {
    const L = this.people;
    for (let i = 0; i < MAX; i++) {
      const a = L[i];
      if (!this.isTarget(a)) continue;
      for (let j = i + 1; j < MAX; j++) {
        const b = L[j];
        if (b.state === 'gone' || b.state === 'dead') continue;
        const dx = a.pos.x - b.pos.x, r = 0.36 * (a.scale + b.scale);
        if (dx > r || dx < -r) continue;
        const dz = a.pos.z - b.pos.z, d2 = dx * dx + dz * dz;
        if (d2 > r * r || d2 < 1e-5) continue;
        const d = Math.sqrt(d2), f = (r - d) * 0.25 / d, ka = a.kind === 'boss' ? 0 : 1, kb = b.kind === 'boss' || b.kind === 'usta' ? 0 : 1;
        a.pos.x += dx * f * ka; a.pos.z += dz * f * ka; b.pos.x -= dx * f * kb; b.pos.z -= dz * f * kb;
      }
    }
  }
}
