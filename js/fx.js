import * as THREE from 'three';
import { merge, box, cyl, ico, instanced, rand } from './util.js';
import { groundY } from './world.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _x = new THREE.Vector3(1, 0, 0), _e = new THREE.Euler();
const BRASS = new THREE.Color(0xd9a441), DUST = new THREE.Color(0xc9b190), SMOKE = new THREE.Color(0x4b423f), FIRE = new THREE.Color(2.6, 1.05, 0.25), EMBER = new THREE.Color(1, 0.62, 0.2);

// Sabit boyutlu havuzlar: oyun sırasında yeni nesne üretilmez.
export class Fx {
  constructor(scene) {
    const lamb = () => new THREE.MeshLambertMaterial({ flatShading: true });
    const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracerM = instanced(scene, box(0.07, 0.07, 1), glow(7, 3.6, 1.1), 72);
    this.cubeM = instanced(scene, box(1, 1, 1), lamb(), 900, { color: true, cast: true });
    this.puffM = instanced(scene, ico(1, 1), lamb(), 220, { color: true });
    this.ringM = instanced(scene, new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), glow(4, 1.6, 0.6), 14);
    this.flashM = instanced(scene, ico(1, 1), glow(6, 3, 1), 14);
    this.holeM = instanced(scene, new THREE.CircleGeometry(0.2, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a2f29, polygonOffset: true, polygonOffsetFactor: -2 }), 260);
    this.shellM = instanced(scene, merge([{ g: cyl(0.014, 0.016, 0.075, 6), c: BRASS }]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x5a3a10 }), 50);
    this.sparkM = instanced(scene, box(1, 1, 1), glow(1, 1, 1), 420, { color: true });
    this.light = new THREE.PointLight(0xffa040, 0, 46, 1.3); scene.add(this.light);
    const pool = (n, extra) => Array.from({ length: n }, (_, i) => ({ i, t: 0, life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), ...extra() }));
    this.tracers = pool(72, () => ({ d: new THREE.Vector3(), q: new THREE.Quaternion(), dist: 0 }));
    this.cubes = pool(900, () => ({ s: 0.1, r: 0, w: 0 }));
    this.puffs = pool(220, () => ({ s: 1 }));
    this.rings = pool(14, () => ({ s: 1 }));
    this.flashes = pool(14, () => ({ s: 1 }));
    this.shells = pool(50, () => ({ r: 0 }));
    this.sparks = pool(420, () => ({ s: 0.1 }));
    this.n = { sparks: 0, tracers: 0, cubes: 0, puffs: 0, rings: 0, flashes: 0, shells: 0, holes: 0 };
  }

  #next(k) { const a = this[k], o = a[this.n[k]]; this.n[k] = (this.n[k] + 1) % a.length; o.t = 0; return o; }

  tracer(from, to) {
    const o = this.#next('tracers');
    o.p.copy(from); o.d.copy(to).sub(from); o.dist = o.d.length(); o.d.divideScalar(o.dist); o.q.setFromUnitVectors(_z, o.d);
    o.life = o.dist / 230;
    return o.life;
  }

  cube(p, color, power, size) {
    const o = this.#next('cubes');
    o.p.copy(p); o.v.set(rand(-1, 1) * power, rand(0.4, 1.5) * power, rand(-1, 1) * power);
    o.s = size * rand(0.6, 1.4); o.life = rand(0.7, 1.7); o.r = rand(0, 6); o.w = rand(-12, 12);
    color.toArray(this.cubeM.instanceColor.array, o.i * 3); this.cubeM.instanceColor.needsUpdate = true;
  }

  puff(p, color, size, life = 0.6, rise = 1.4) {
    const o = this.#next('puffs');
    o.p.copy(p); o.v.set(rand(-1.2, 1.2), rise * rand(0.6, 1.5), rand(-1.2, 1.2)); o.s = size; o.life = life * rand(0.8, 1.3);
    color.toArray(this.puffM.instanceColor.array, o.i * 3); this.puffM.instanceColor.needsUpdate = true;
  }

  // Hızı kadar uzayan ışıklı kıvılcım.
  spark(p, color, power, size) {
    const o = this.#next('sparks'), a = this.sparkM.instanceColor.array;
    o.p.copy(p); o.v.set(rand(-1, 1) * power, rand(-0.3, 1.5) * power, rand(-1, 1) * power); o.s = size * rand(0.6, 1.3); o.life = rand(0.3, 0.8);
    a[o.i * 3] = color.r * 4; a[o.i * 3 + 1] = color.g * 4; a[o.i * 3 + 2] = color.b * 4; this.sparkM.instanceColor.needsUpdate = true;
  }

  dust(p) {
    this.puff(p, DUST, rand(0.3, 0.5), 0.45, 2.4); this.puff(p, DUST, rand(0.18, 0.32), 0.6, 3.4);
    for (let i = 0; i < 2; i++) this.cube(p, DUST, 3, 0.1);
    if (groundY(p.x, p.z) === 0 && p.y < 0.2) {
      const i = this.n.holes; this.n.holes = (i + 1) % 260;
      _m.compose(_p.set(p.x, 0.012 + (i % 9) * 0.0006, p.z), _q.identity(), _s.setScalar(rand(0.7, 1.3))).toArray(this.holeM.instanceMatrix.array, i * 16);
      this.holeM.instanceMatrix.needsUpdate = true;
    }
  }

  // Vurulan kişi kan yerine kendi renginde piksellere dağılır.
  burst(p, color, n, power = 4, size = 0.15) { for (let i = 0; i < n; i++) this.cube(p, color, power, size); }

  explode(p, r) {
    const a = this.#next('rings'); a.p.copy(p); a.p.y += 0.1; a.s = r * 1.5; a.life = 0.35;
    const f = this.#next('flashes'); f.p.copy(p); f.p.y += 0.6; f.s = r * 0.6; f.life = 0.13;
    for (let i = 0; i < 4; i++) this.puff(_p.set(p.x + rand(-0.8, 0.8), p.y + 0.4, p.z + rand(-0.8, 0.8)), i % 2 ? SMOKE : DUST, rand(0.6, 1.1), 0.8, 3);
  }

  // Bomba ve roket: parlama, iki halka, ateş topu, duman, kıvılcım ve bir anlık ışık.
  blast(p, r) {
    this.explode(p, r);
    const a = this.#next('rings'); a.p.copy(p); a.p.y += 0.16; a.s = r * 1.05; a.life = 0.6;
    for (let i = 0; i < 26; i++) {
      const t = rand(0, 6.28), d = Math.sqrt(Math.random()) * r * 0.62, hot = i < 14;
      this.puff(_p.set(p.x + Math.cos(t) * d, p.y + rand(0.3, 1.6), p.z + Math.sin(t) * d), hot ? FIRE : i % 2 ? SMOKE : DUST, r * rand(0.16, 0.34), hot ? 0.42 : 1.1, hot ? 5 : 4);
    }
    for (let i = 0; i < 60; i++) this.spark(_p.set(p.x, p.y + 0.5, p.z), EMBER, r * 2.2, 0.14);
    for (let i = 0; i < 26; i++) this.cube(_p.set(p.x, p.y + 0.3, p.z), DUST, r * 1.5, 0.24);
    this.light.position.set(p.x, p.y + 3, p.z); this.light.intensity = r * 60;
  }

  shell(p, v) { const o = this.#next('shells'); o.p.copy(p); o.v.copy(v); o.life = 0.9; o.r = rand(0, 6); }

  clear() {
    for (const k of ['tracers', 'cubes', 'puffs', 'rings', 'flashes', 'shells', 'sparks']) for (const o of this[k]) o.life = 0;
    this.holeM.instanceMatrix.array.fill(0); this.holeM.instanceMatrix.needsUpdate = true;
  }

  #run(list, mesh, dt, fn) {
    const arr = mesh.instanceMatrix.array;
    for (const o of list) {
      if (o.t < o.life) { o.t += dt; fn(o, Math.min(1, o.t / o.life)); _m.toArray(arr, o.i * 16); }
      else if (arr[o.i * 16 + 15] !== 0) arr.fill(0, o.i * 16, o.i * 16 + 16);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt, real) {
    this.#run(this.tracers, this.tracerM, real, (o, k) => {
      const len = Math.min(5, o.dist * 0.4);
      _m.compose(_p.copy(o.p).addScaledVector(o.d, Math.max(len / 2, k * o.dist - len / 2)), o.q, _s.set(1, 1, len));
    });
    this.#run(this.cubes, this.cubeM, dt, (o, k) => {
      o.v.y -= 20 * dt; o.p.addScaledVector(o.v, dt);
      const g = groundY(o.p.x, o.p.z) + o.s * 0.5;
      if (o.p.y < g) { o.p.y = g; o.v.y *= -0.35; o.v.x *= 0.6; o.v.z *= 0.6; o.w *= 0.4; }
      o.r += o.w * dt;
      _m.compose(o.p, _q.setFromEuler(_e.set(o.r, o.r * 0.7, 0)), _s.setScalar(o.s * (1 - k * k * k)));
    });
    this.#run(this.sparks, this.sparkM, dt, (o, k) => {
      o.v.y -= 13 * dt; o.v.multiplyScalar(1 - 1.6 * dt); o.p.addScaledVector(o.v, dt);
      const v = o.v.length() || 1, s = o.s * (1 - k * k);
      _m.compose(o.p, _q.setFromUnitVectors(_z, _p.copy(o.v).divideScalar(v)), _s.set(s, s, s + v * 0.05 * (1 - k)));
    });
    this.light.intensity *= Math.exp(-9 * dt);
    this.#run(this.puffs, this.puffM, dt, (o, k) => {
      o.v.multiplyScalar(1 - 2.2 * dt); o.p.addScaledVector(o.v, dt);
      _m.compose(o.p, _q.identity(), _s.setScalar(o.s * Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI)));
    });
    this.#run(this.rings, this.ringM, dt, (o, k) => _m.compose(o.p, _q.identity(), _s.setScalar(o.s * (1 - (1 - k) ** 3))));
    this.#run(this.flashes, this.flashM, dt, (o, k) => _m.compose(o.p, _q.identity(), _s.setScalar(o.s * (1 - k * 0.7))));
    this.#run(this.shells, this.shellM, real, (o) => {
      o.v.y -= 9 * real; o.p.addScaledVector(o.v, real); o.r += 22 * real;
      _m.compose(o.p, _q.setFromAxisAngle(_x, o.r), _s.setScalar(1));
    });
  }
}
