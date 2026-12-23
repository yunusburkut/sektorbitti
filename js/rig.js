import * as THREE from 'three';
import { merge, box, cyl, clamp, damp, rand } from './util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const HALF = Math.PI / 2, TILT = -0.41; // kameranın aşağı eğimi

// Helikopter: kabin çerçevesi, minigun, kollar ve kamera. Kamera kabinin içinde döner.
export class Rig {
  constructor(scene) {
    this.root = new THREE.Group();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.08, 420);
    this.cam.rotation.order = 'YXZ';
    this.root.add(this.cam);
    scene.add(this.root);
    this.angle = 0; this.sweep = 1; this.bank = 0; this.trauma = 0; this.kick = 0; this.barrel = 0;
    this.yaw = 0; this.pitch = 0; this.approach = 1; this.zoom = 0; this.mag = 1; this.last = { x: 0, y: 0 }; this.punch = 0; this.heave = 0; this.bead = { a: 0, v: 0, b: 0, u: 0 };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const metal = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 60, specular: 0x9a7a5a });

    // Kabin
    this.left = new THREE.Mesh(merge([{ g: box(0.34, 2.6, 0.5), c: 0x39443f }, { g: box(0.05, 2.6, 0.06), c: 0xc8482c, p: [0.17, 0, -0.24] }, { g: cyl(0.014, 0.014, 0.6, 6), c: 0xd8b04a, p: [0.21, -0.1, -0.14] }, { g: box(0.06, 0.025, 0.03), c: 0xd8b04a, p: [0.19, 0.2, -0.14] }, { g: box(0.06, 0.025, 0.03), c: 0xd8b04a, p: [0.19, -0.4, -0.14] }]), mat);
    this.right = new THREE.Mesh(merge([{ g: box(0.34, 2.6, 0.5), c: 0x39443f }, { g: box(0.05, 2.6, 0.06), c: 0xc8482c, p: [-0.17, 0, -0.24] }]), mat);
    const shell = [{ g: box(5, 0.5, 0.5), c: 0x39443f, p: [0, 0.72, -1.05] }, { g: box(5, 0.14, 0.7), c: 0x2e3633, p: [0, -1.17, -0.86] }, { g: box(5, 0.05, 0.08), c: 0xc8482c, p: [0, -1.09, -1.2] }];
    for (let x = -2.4; x <= 2.4; x += 0.12) shell.push({ g: box(0.035, 0.008, 0.4), c: 0x414b47, p: [x, -1.095, -0.86] });
    for (const x of [-1.5, 1.5]) shell.push({ g: cyl(0.05, 0.05, 1, 6), c: 0x24211f, p: [x, -1.6, -1.35], r: [0.5, 0, 0] });
    shell.push({ g: cyl(0.06, 0.06, 5, 6), c: 0x24211f, p: [0, -1.95, -1.6], r: [0, 0, HALF] });
    this.root.add(this.left, this.right, new THREE.Mesh(merge(shell), mat));

    // Çay bardağı: atış sarsıntısında titrer
    this.tea = new THREE.Group();
    this.tea.add(new THREE.Mesh(merge([
      { g: cyl(0.075, 0.06, 0.014, 14), c: 0xf3eee4 },
      { g: cyl(0.036, 0.026, 0.05, 10), c: 0xb4431c, p: [0, 0.035, 0] }, { g: cyl(0.042, 0.03, 0.035, 10), c: 0xc9541f, p: [0, 0.077, 0] },
      { g: box(0.09, 0.006, 0.012), c: 0xd8d8de, p: [0.05, 0.012, 0.045], r: [0, 0.6, 0] }, { g: box(0.024, 0.02, 0.024), c: 0xffffff, p: [-0.05, 0.017, 0.035] },
    ]), mat));
    const glass = new THREE.Mesh(new THREE.LatheGeometry([[0.03, 0.01], [0.038, 0.035], [0.029, 0.06], [0.046, 0.115]].map(([x, y]) => new THREE.Vector2(x, y)), 14),
      new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, shininess: 120, side: THREE.DoubleSide, depthWrite: false }));
    this.tea.add(glass);
    this.root.add(this.tea);

    // Tavandan sallanan kehribar boncuk dizisi
    this.beads = new THREE.Group();
    const bl = [];
    for (let i = 0; i < 25; i++) {
      const a = i / 25 * Math.PI * 2;
      bl.push({ g: new THREE.IcosahedronGeometry(0.0135, 1), c: i % 8 ? 0xd47a1e : 0x7d2a12, p: [Math.sin(a) * 0.055, -0.17 + Math.cos(a) * 0.16, 0] });
    }
    bl.push({ g: cyl(0.006, 0.02, 0.09, 6), c: 0x8c1c14, p: [0, -0.385, 0] });
    this.beads.add(new THREE.Mesh(merge(bl), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0xffc27a })));
    this.root.add(this.beads);

    // Minigun: yerel -z namlu yönü
    this.gun = new THREE.Group(); this.gun.position.set(0.03, -0.72, -1.04); this.gun.scale.setScalar(0.84);
    const G = 0x34343a, L = 0x55555e;
    const body = [
      { g: cyl(0.085, 0.085, 0.26, 10), c: G, p: [0, 0, 0.02], r: [HALF, 0, 0] }, { g: cyl(0.1, 0.1, 0.05, 10), c: 0xc8482c, p: [0, 0, -0.1], r: [HALF, 0, 0] },
      { g: box(0.17, 0.13, 0.2), c: 0x2a2a2f, p: [0, 0.01, 0.2] }, { g: box(0.06, 0.05, 0.24), c: L, p: [0, 0.1, 0.1] },
      { g: box(0.3, 0.03, 0.03), c: L, p: [0, 0, 0.31] },
      { g: cyl(0.017, 0.017, 0.15, 6), c: 0x1c1c20, p: [-0.14, 0.02, 0.32] }, { g: cyl(0.017, 0.017, 0.15, 6), c: 0x1c1c20, p: [0.14, 0.02, 0.32] },
      { g: box(0.2, 0.16, 0.22), c: 0x4d5a3e, p: [-0.26, -0.13, 0.1] },
    ];
    for (let i = 0; i < 6; i++) body.push({ g: box(0.055, 0.03, 0.09), c: i % 2 ? 0xd9a441 : 0xb98630, p: [-0.09 - i * 0.034, 0.03 - i * i * 0.004, 0.08], r: [0, 0, 0.25 + i * 0.12] });
    // Kollar: siyah takım elbise, beyaz manşet, mühür yüzük
    for (const s of [-1, 1]) {
      // Bilekten dirseğe giden eksen
      const dir = new THREE.Vector3(s * 0.2, -0.3, 0.62).normalize(), r = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).toArray().slice(0, 3);
      const along = (d) => [s * 0.147 + dir.x * d, 0.01 + dir.y * d, 0.37 + dir.z * d];
      body.push({ g: new THREE.IcosahedronGeometry(0.055, 1), c: 0xe0a87c, p: [s * 0.147, 0.02, 0.35], s: [0.95, 0.8, 1.05] });
      for (let f = 0; f < 4; f++) body.push({ g: new THREE.CapsuleGeometry(0.0125, 0.055, 2, 6), c: 0xd59b70, p: [s * 0.143, 0.056 - f * 0.024, 0.3], r: [0, 0, HALF] });
      if (s > 0) body.push({ g: box(0.022, 0.024, 0.02), c: 0xf0c04a, p: [0.165, 0.058, 0.27] });
      body.push({ g: cyl(0.05, 0.047, 0.07, 10), c: 0xf7f2e8, p: along(0.06), r });
      body.push({ g: cyl(0.1, 0.057, 0.6, 10), c: 0x26242b, p: along(0.385), r });
    }
    this.gunBody = new THREE.Mesh(merge(body), metal);
    const bar = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; bar.push({ g: cyl(0.0155, 0.0155, 0.74, 6), c: L, p: [Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.47], r: [HALF, 0, 0] }); }
    for (const z of [-0.3, -0.6, -0.8]) bar.push({ g: cyl(0.074, 0.074, 0.022, 12), c: G, p: [0, 0, z], r: [HALF, 0, 0] });
    this.barrels = new THREE.Mesh(merge(bar), metal.clone());
    this.barrels.material.emissive = new THREE.Color(0xff3a0a); this.barrels.material.emissiveIntensity = 0;
    this.flash = new THREE.Mesh(merge([0, 1, 2].map((i) => ({ g: new THREE.ConeGeometry(0.07, 0.42, 5), p: [0, 0, -1.02], r: [-HALF, 0, i] })).concat([0, 1, 2, 3, 4].map((i) => ({ g: new THREE.ConeGeometry(0.035, 0.24, 4), p: [Math.cos(i * 1.257) * 0.1, Math.sin(i * 1.257) * 0.1, -0.88], r: [0, 0, i * 1.257 - HALF] })))),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.4, 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.gun.add(this.gunBody, this.barrels, this.flash);
    this.root.add(this.gun);
    this.light = new THREE.PointLight(0xffa040, 0, 9, 1.6); this.light.position.set(0.05, -0.45, -1.7); this.root.add(this.light);
    const cabin = new THREE.PointLight(0xffd9b0, 1.1, 5, 1.4); cabin.position.set(0.1, 0.5, 0.5); this.root.add(cabin);
  }

  resize(aspect) {
    this.cam.aspect = aspect;
    // Dikey ekranda FOV az büyür (kalabalık küçülmesin), eksik yan görüşü geniş dönüş kapatır.
    const tall = clamp((1.25 - aspect) / 0.8, 0, 1);
    this.cam.fov = 55 + tall * 13; this.tan = Math.tan(this.cam.fov * Math.PI / 360); this.turn = 0.36 + tall * 0.16;
    this.gunY = -0.72 - tall * 0.14; this.gunZ = -1.04 - tall * 0.2;
    this.cam.updateProjectionMatrix();
    const hw = this.tan * aspect;
    const post = 1.1 * Math.tan(Math.min(1.25, Math.atan(hw) + 0.2)) + 0.17; // düz bakışta kadraj dışı, yana bakınca kenarda görünür
    this.left.position.set(-post, -0.2, -1.1); this.right.position.set(post, -0.2, -1.1);
    this.beads.position.set(hw * 0.84, 0.13, -1.02); this.beads.scale.setScalar(0.85);
    this.tea.position.set(Math.min(0.62, hw * 0.62), -1.085, -0.94);
  }

  muzzle(out) { return this.barrels.localToWorld(out.set(0, 0, -0.9)); }

  ejector(out) { return this.gun.localToWorld(out.set(0.1, 0, 0.05)); }

  shake(x) { this.trauma = Math.min(1, this.trauma + x); }

  // Yakınlaşınca imlecin altındaki nokta yerinde kalır; imleç kenara gelince görüş o yöne kayar.
  #look(aim, on, dt) {
    const { atan, atan2, sin, cos, hypot, sqrt } = Math, old = Math.tan(this.cam.fov * Math.PI / 360), asp = this.cam.aspect;
    this.zoom = damp(this.zoom, on ? 1 : 0, 11, dt); this.punch = damp(this.punch, 0, 9, dt); this.mag = 1 + this.zoom * 1.3;
    const tan = this.tan / (this.mag * (1 + this.punch * 0.08));
    if (Math.abs(tan - old) > 1e-5) {
      // İmlecin baktığı yönü (az, el) eski görüş açısıyla bul, yenisiyle aynı yöne bakacak dönüşü çöz.
      let x = aim.x * old * asp, y = aim.y * old, f = this.pitch + TILT;
      const az = this.yaw - atan2(x, cos(f) - y * sin(f)), el = atan2(y * cos(f) + sin(f), hypot(x, y * sin(f) - cos(f)));
      x = aim.x * tan * asp; y = aim.y * tan;
      f = Math.asin(clamp(sin(el) * sqrt((x * x + y * y + 1) / (1 + y * y)), -1, 1)) - atan(y);
      this.yaw = az + atan2(x, cos(f) - y * sin(f)); this.pitch = f - TILT;
      this.cam.fov = atan(tan) * 360 / Math.PI; this.cam.updateProjectionMatrix();
    }
    const dx = aim.x - this.last.x, dy = aim.y - this.last.y; this.last.x = aim.x; this.last.y = aim.y;
    if (!on) { this.yaw = damp(this.yaw, -aim.x * this.turn, 7, dt); this.pitch = damp(this.pitch, aim.y * 0.2, 7, dt); return; }
    const edge = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.7) * 3 * dt, gain = tan / this.tan;
    const my = this.turn + atan(this.tan * asp) - atan(tan * asp), mp = 0.2 + atan(this.tan) - atan(tan);
    this.yaw = clamp(this.yaw - dx * this.turn * gain - edge(aim.x), -my, my); this.pitch = clamp(this.pitch + dy * 0.2 * gain + edge(aim.y) * 0.5, -mp, mp);
  }

  // aim: ekran koordinatı (-1..1). steer: oyuncunun yana kayma isteği.
  update(dt, t, { aim, zoom, steer, target, spin, firing, heat, rage, calm }) {
    if (steer) this.sweep = damp(this.sweep, steer * 3.4, 3, dt);
    else this.sweep = damp(this.sweep, Math.sign(this.sweep || 1), 1.2, dt);
    this.angle += this.sweep * 0.055 * dt;
    if (Math.abs(this.angle) > 1.12) { this.angle = Math.sign(this.angle) * 1.12; this.sweep = -Math.sign(this.angle) * 0.4; }
    const A = this.approach, R = 29 + Math.sin(t * 0.21) * 2 + A * A * 60, H = 14.6 + Math.sin(t * 0.33) * 0.9 + A * A * 26;
    this.root.position.set(Math.sin(this.angle) * R, H + Math.sin(t * 1.7) * 0.09, Math.cos(this.angle) * R - 1);
    this.bank = damp(this.bank, -this.sweep * 0.028, 2, dt);
    this.root.rotation.set(0, this.angle, this.bank + Math.sin(t * 0.8) * 0.007);

    this.#look(aim, zoom, dt); this.heave = damp(this.heave, 0, 7, dt);
    this.gun.position.set(0.03, this.gunY - this.zoom * 0.2 - this.heave * 0.05, this.gunZ + this.heave * 0.16);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const k = this.trauma * this.trauma * (calm ? 0.25 : 1), z = k / this.mag, n = (s) => Math.sin(t * 61 * s + s * 9) * 0.6 + Math.sin(t * 97 * s + s * 4) * 0.4;
    const vib = calm ? 0 : 0.0011;
    this.cam.rotation.set(TILT + this.pitch + n(1) * z * 0.05 + n(3.1) * vib, this.yaw + n(1.31) * z * 0.05, n(0.83) * k * 0.05);
    this.cam.position.set(n(0.7) * k * 0.03, n(1.13) * k * 0.03, 0);
    this.root.updateMatrixWorld(true);

    // Namlu hedefe döner
    _v.copy(target); this.root.worldToLocal(_v).sub(this.gun.position);
    _m.lookAt(_w.set(0, 0, 0), _v, this.gun.up); _q.setFromRotationMatrix(_m);
    this.gun.quaternion.slerp(_q, 1 - Math.exp(-22 * dt));
    this.kick = damp(this.kick, firing ? 1 : 0, 18, dt);
    this.gunBody.position.z = this.kick * (0.018 + Math.random() * 0.014); this.barrels.position.z = this.gunBody.position.z;
    this.barrel += spin * 34 * dt; this.barrels.rotation.z = this.barrel;
    this.barrels.material.emissiveIntensity = heat * heat * 1.5;
    this.flash.visible = firing && Math.random() < 0.8;
    if (this.flash.visible) { this.flash.rotation.z = Math.random() * 6; const s = (rage ? 0.95 : 0.68) * rand(0.7, 1.2); this.flash.scale.set(s, s, 0.7 + s * 0.3); }
    this.light.intensity = this.flash.visible ? (rage ? 6 : 3) : 0;

    // Boncuklar sarkaç gibi salınır, bardak zıplar
    const b = this.bead;
    b.v += (-b.a * 34 - b.v * 1.5 + this.sweep * 1.1 + (firing ? rand(-22, 22) : 0)) * dt; b.a += b.v * dt;
    b.u += (-b.b * 30 - b.u * 1.6 + (firing ? rand(-26, 26) : Math.sin(t * 2.1))) * dt; b.b += b.u * dt;
    this.beads.rotation.set(clamp(b.b, -0.7, 0.7), 0.5, clamp(b.a, -0.8, 0.8));
    const j = firing && !calm ? 1 : 0.06;
    this.tea.position.y = -1.085 + Math.abs(Math.sin(t * 47)) * 0.01 * j; this.tea.rotation.set(Math.sin(t * 53) * 0.05 * j, 0.6, Math.cos(t * 41) * 0.05 * j);
    this.root.updateMatrixWorld(true);
  }
}
