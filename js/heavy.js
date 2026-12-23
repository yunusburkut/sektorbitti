import * as THREE from 'three';
import { merge, box, cyl, ico, rand, clamp } from './util.js';

const G = 24, FALL = 0.95, SWELL = 0.3, BOMB = 2, ROCKET = 1.8; // son ikisi: model ölçeği
const _spin = new THREE.Quaternion(), _a = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const SMOKE = new THREE.Color(0xe8ded0), FIRE = new THREE.Color(1, 0.55, 0.15);

// Bomba yay çizerek düşer, yerde ezilir, şişer, patlar. Roket hızlanarak düz gider.
export class Heavy {
  constructor(scene, fx) {
    this.fx = fx; this.onLand = this.onBoom = null;
    const mat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 70, specular: 0x8a7a6a });
    const bomb = merge([
      { g: ico(0.72, 2), c: 0x2a2730 }, { g: cyl(0.735, 0.735, 0.16, 14), c: 0xe4572e }, { g: cyl(0.2, 0.26, 0.22, 8), c: 0x55505c, p: [0, 0.76, 0] },
      { g: cyl(0.04, 0.04, 0.36, 5), c: 0xf4ead5, p: [0.07, 1, 0], r: [0, 0, -0.4] }, { g: ico(0.1, 1), c: 0xffd24a, p: [0.15, 1.18, 0] },
      { g: box(0.2, 0.26, 0.06), c: 0xffffff, p: [-0.2, 0.3, 0.6] }, { g: box(0.2, 0.26, 0.06), c: 0xffffff, p: [0.2, 0.3, 0.6] },
    ]);
    const rocket = merge([
      { g: cyl(0.17, 0.17, 1.1, 9), c: 0xf4ead5, r: [Math.PI / 2, 0, 0] }, { g: cyl(0, 0.24, 0.5, 9), c: 0xe4572e, p: [0, 0, 0.78], r: [Math.PI / 2, 0, 0] },
      { g: cyl(0.175, 0.175, 0.14, 9), c: 0x2f8f8b, p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0] }, { g: box(0.8, 0.05, 0.36), c: 0xe4572e, p: [0, 0, -0.5] }, { g: box(0.05, 0.8, 0.36), c: 0xe4572e, p: [0, 0, -0.5] },
    ]);
    this.list = [];
    for (const [kind, geo, n] of [['bomb', bomb, 3], ['rocket', rocket, 4]]) for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh);
      this.list.push({ kind, mesh, on: false, t: 0, puff: 0, landed: false, from: new THREE.Vector3(), to: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 0, v: 0, dist: 0 });
    }
  }

  clear() { for (const o of this.list) o.on = o.mesh.visible = false; }

  fire(kind, from, to) {
    const o = this.list.find((x) => x.kind === kind && !x.on);
    if (!o) return false;
    o.on = o.mesh.visible = true; o.landed = false; o.t = o.s = o.puff = 0; o.v = 22; o.from.copy(from); o.to.copy(to); o.p.copy(from);
    o.dist = from.distanceTo(to); o.q.setFromUnitVectors(_z, _a.copy(to).sub(from).normalize());
    return true;
  }

  // Ölçek dünya eksenlerinde uygulanır: ezilme her zaman dikeydir.
  #set(o, sx, sy, sz, q) { o.mesh.matrix.makeScale(sx * BOMB, sy * BOMB, sz * BOMB).setPosition(o.p).multiply(_r.makeRotationFromQuaternion(q)); }

  update(dt) {
    for (const o of this.list) {
      if (!o.on) continue;
      o.t += dt; o.puff -= dt;
      if (o.kind === 'rocket') {
        o.v += 150 * dt; o.s += o.v * dt;
        const k = clamp(o.s / o.dist, 0, 1), st = 1 + Math.min(0.9, o.v / 90);
        o.p.lerpVectors(o.from, o.to, k); o.p.y += Math.sin(k * Math.PI) * 0.6 + Math.sin(o.t * 34) * 0.05;
        _q.copy(o.q).multiply(_spin.setFromAxisAngle(_z, o.t * 9));
        o.mesh.matrix.compose(o.p, _q, _a.set(ROCKET / Math.sqrt(st), ROCKET / Math.sqrt(st), ROCKET * st).multiplyScalar(Math.min(1, o.t * 9)));
        if (o.puff < 0 && o.s > 9) { o.puff = 0.016; this.fx.puff(o.p, SMOKE, rand(0.3, 0.6) * Math.min(1, o.s / 22), 0.55, 0.6); this.fx.spark(o.p, FIRE, 3, 0.09); } // ilk 9 m dumansız: kameranın önünü kapatmasın
        if (k >= 1) this.#boom(o);
        continue;
      }
      if (o.t < FALL) {
        const t = o.t, vy = (o.to.y - o.from.y) / FALL + G * (FALL / 2 - t);
        o.p.lerpVectors(o.from, o.to, t / FALL); o.p.y = o.from.y + ((o.to.y - o.from.y) / FALL + G * FALL / 2) * t - G * t * t / 2 + 0.7 * BOMB;
        const y = 1 + Math.min(0.4, Math.abs(vy) * 0.016), x = 1 / Math.sqrt(y);
        this.#set(o, x, y, x, _q.setFromEuler(_e.set(t * 5, 0.4, t * 3)));
        if (o.puff < 0) { o.puff = 0.03; this.fx.spark(o.p, FIRE, 2.5, 0.08); }
        continue;
      }
      if (!o.landed) { o.landed = true; this.onLand?.(o); }
      // Yere çarpınca yassılır, sonra patlamadan hemen önce şişer.
      const k = (o.t - FALL) / SWELL, y = k < 0.35 ? 1 - Math.sin(k / 0.35 * Math.PI / 2) * 0.58 : 0.42 + (k - 0.35) / 0.65 * 1.25, x = k < 0.35 ? 1 / Math.sqrt(y) : 1.54 + (k - 0.35) * 0.35;
      o.p.set(o.to.x, o.to.y + 0.7 * BOMB * y, o.to.z); this.#set(o, x, y, x, _q.identity());
      if (k >= 1) this.#boom(o);
    }
  }

  #boom(o) { o.on = o.mesh.visible = false; this.onBoom(o.kind, o.to); }
}
