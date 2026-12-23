import * as THREE from 'three';
import { merge, box, cyl, ico, canvasTexture, instanced, rand, pick, stepBody, clamp } from './util.js';
import { LED, SIGNS } from './lines.js';

export const FONT = '"Saira Extra Condensed", "Arial Narrow", sans-serif';
export const STAGE = { x0: -11, x1: 11, z0: -27, z1: -19.5, y: 1.2 };
export const TABLE_Y = 1.15;
export const LONE = { x: 7.6, z: 15.2 }; // tek başına çalışan gerçek geliştiricinin masası

const LAMB = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });

export function groundY(x, z) {
  return x > STAGE.x0 && x < STAGE.x1 && z > STAGE.z0 && z < STAGE.z1 ? STAGE.y : 0;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.tables = [];
    for (const [r, z] of [-12, -5, 2.5, 10].entries()) {
      for (const x of [-16, -5.6, 5.6, 16]) {
        if (r === 3 && x === 5.6) continue; // yalnız masanın yeri
        this.tables.push({ x: x + rand(-0.5, 0.5), z: z + rand(-0.4, 0.4), w: 5.2, d: 1.5 });
      }
    }
    this.lone = { x: LONE.x, z: LONE.z, w: 2.6, d: 1.3 };
    this.tables.push(this.lone);
    this.#lights();
    this.#sky();
    this.#ground();
    this.#statics();
    this.#signs();
    this.#props();
  }

  #lights() {
    const s = this.scene;
    s.fog = new THREE.Fog(0xe2b48c, 60, 210);
    s.add(new THREE.HemisphereLight(0xb9d0e6, 0x8a6a55, 1.9));
    const sun = this.sun = new THREE.DirectionalLight(0xffc58a, 4.2);
    sun.position.set(-38, 30, -26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = -42; c.right = 42; c.top = 34; c.bottom = -34; c.near = 5; c.far = 120;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    s.add(sun, sun.target);
  }

  #sky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: new THREE.Vector3(-38, 13, -46).normalize() } },
      vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun;
        void main(){ vec3 n=normalize(d); float h=clamp(n.y,0.,1.);
          vec3 c=mix(vec3(.90,.50,.27),vec3(.78,.62,.52),smoothstep(0.,.14,h));
          c=mix(c,vec3(.20,.36,.50),smoothstep(.1,.6,h));
          float s=max(dot(n,sun),0.); c+=vec3(1.,.62,.3)*(pow(s,10.)*.5+pow(s,600.)*9.);
          gl_FragColor=vec4(c,1.); }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 16), mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }

  #ground() {
    const outer = new THREE.Mesh(new THREE.CircleGeometry(300, 48), new THREE.MeshLambertMaterial({ color: 0x6f7b52 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.06; outer.receiveShadow = true;
    this.scene.add(outer);

    const W = 68, D = 58, K = 30;
    const tex = canvasTexture(W * K, D * K, (g, w, h) => {
      g.fillStyle = '#b7a68f'; g.fillRect(0, 0, w, h);
      const tile = 2 * K;
      for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) {
        const v = rand(-9, 9) | 0;
        g.fillStyle = `rgb(${182 + v},${166 + v},${144 + v})`;
        g.fillRect(x + 1.5, y + 1.5, tile - 3, tile - 3);
      }
      // Zemine boyanmış etkinlik logosu
      g.save(); g.translate(w / 2, h / 2 + 2 * K);
      g.globalAlpha = 0.82;
      g.strokeStyle = '#a8321f'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, 11.5 * K, 0, 7); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 10.8 * K, 0, 7); g.stroke();
      g.fillStyle = '#a8321f'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 ${9 * K}px ${FONT}`; g.fillText('JAM', 0, 0.6 * K, 18 * K);
      g.restore();
      g.strokeStyle = 'rgba(245,232,208,.7)'; g.lineWidth = 7; g.strokeRect(K, K, w - 2 * K, h - 2 * K);
      // Kablolar ve lekeler
      g.strokeStyle = 'rgba(35,28,26,.75)'; g.lineWidth = 3.5;
      for (const t of this.tables) {
        const x = (t.x + W / 2) * K, y = (t.z + D / 2) * K;
        g.beginPath(); g.moveTo(x, y);
        g.bezierCurveTo(x + rand(-90, 90), y - 120, w / 2 + rand(-200, 200), y - 60, w / 2 + rand(-250, 250), 9 * K); g.stroke();
      }
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(60,42,32,${rand(0.05, 0.2)})`;
        g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(6, 34), rand(5, 24), rand(0, 3), 0, 7); g.fill();
      }
    });
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshLambertMaterial({ map: tex }));
    plaza.rotation.x = -Math.PI / 2; plaza.receiveShadow = true;
    this.scene.add(plaza);
  }

  #statics() {
    const p = [], glow = [];
    const wood = 0xc79a63, dark = 0x2c2a2e, steel = 0x6b6d73;
    for (const t of this.tables) {
      p.push({ g: box(t.w, 0.12, t.d), c: wood, p: [t.x, TABLE_Y - 0.06, t.z] });
      for (const sx of [-1, 1]) p.push({ g: box(0.12, TABLE_Y, t.d * 0.8), c: dark, p: [t.x + sx * (t.w / 2 - 0.3), TABLE_Y / 2, t.z] });
    }
    // Sahne
    const cx = 0, cz = (STAGE.z0 + STAGE.z1) / 2;
    p.push({ g: box(22, STAGE.y, 7.5), c: 0x3a3337, p: [cx, STAGE.y / 2, cz] });
    p.push({ g: box(22.4, 0.14, 7.9), c: 0x54474a, p: [cx, STAGE.y, cz] });
    for (const sx of [-1, 1]) {
      p.push({ g: box(0.5, 10.5, 0.5), c: steel, p: [sx * 9.9, 5.2, -27.2] });
      p.push({ g: box(2.4, 1.6, 1.8), c: dark, p: [sx * 12.8, 0.8, -20.4] });
      p.push({ g: box(2.1, 1.6, 1.6), c: 0x1f1d20, p: [sx * 12.8, 2.4, -20.4] });
      p.push({ g: box(1.8, 1.5, 1.5), c: dark, p: [sx * 12.8, 3.95, -20.4] });
      for (const y of [0.8, 2.4, 3.95]) p.push({ g: cyl(0.55, 0.55, 0.1, 12), c: 0x77706c, p: [sx * 12.8, y, -19.45 - (y > 3 ? 0.17 : y > 1 ? 0.12 : 0)], r: [Math.PI / 2, 0, 0] });
    }
    p.push({ g: box(20.6, 0.5, 0.6), c: steel, p: [0, 10.4, -27.2] });
    p.push({ g: box(18.6, 8.2, 0.4), c: 0x18161a, p: [0, 5.9, -27.3] });
    for (let x = -8; x <= 8; x += 4) {
      p.push({ g: box(0.5, 0.6, 0.6), c: dark, p: [x, 9.95, -26.7] });
      glow.push({ g: box(0.4, 0.12, 0.4), c: 0xfff0cc, p: [x, 9.6, -26.6] });
    }
    // Kürsü
    p.push({ g: box(1.3, 1.5, 0.8), c: 0xc8482c, p: [-6.5, STAGE.y + 0.75, -21.2] });

    // Çadırlar
    const roofs = [0xd9532f, 0xf1e4cb, 0x2f6f73, 0xe2a03a, 0xf1e4cb, 0xd9532f];
    this.tents = [];
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1, x = side * 28, z = -13 + (i % 3) * 11.5;
      this.tents.push({ x, z, side });
      p.push({ g: new THREE.ConeGeometry(4.4, 2.2, 4), c: roofs[i], p: [x, 4.5, z], r: [0, Math.PI / 4, 0] });
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.push({ g: cyl(0.09, 0.09, 3.5, 6), c: 0xe9e2d4, p: [x + a * 2.9, 1.75, z + b * 2.9] });
      p.push({ g: box(0.9, 1.2, 4.6), c: 0x8d5a3c, p: [x - side * 2.4, 0.6, z] });
      p.push({ g: box(1.1, 0.1, 4.8), c: 0xe8d7b6, p: [x - side * 2.4, 1.22, z] });
    }

    // Çay arabası
    const tx = -17, tz = 21.5;
    p.push({ g: box(6.4, 3, 2.8), c: 0x2f6f73, p: [tx, 2.1, tz] });
    p.push({ g: box(1.7, 2, 2.6), c: 0x24585c, p: [tx + 4, 1.6, tz] });
    p.push({ g: box(1.2, 0.9, 2.7), c: 0x9fc2c4, p: [tx + 4.2, 2.1, tz] });
    p.push({ g: box(4.8, 0.1, 1.7), c: 0xf1e4cb, p: [tx - 0.4, 3.3, tz - 2.1], r: [0.35, 0, 0] });
    p.push({ g: box(4.4, 1.1, 0.1), c: 0x1f1d20, p: [tx - 0.4, 2.4, tz - 1.42] });
    for (const a of [-2, 3.6]) for (const b of [-1.3, 1.3]) p.push({ g: cyl(0.55, 0.55, 0.3, 12), c: 0x1b1a1c, p: [tx + a, 0.55, tz + b], r: [Math.PI / 2, 0, 0] });

    // Ampul dizileri
    const poles = [[-23, -16], [-23, 1], [-23, 17], [23, -16], [23, 1], [23, 17], [0, 19]];
    for (const [x, z] of poles) p.push({ g: cyl(0.1, 0.14, 7, 6), c: 0x4a4245, p: [x, 3.5, z] });
    const wires = [[0, 3], [1, 4], [0, 1], [1, 2], [3, 4], [4, 5], [2, 6], [5, 6]];
    for (const [a, b] of wires) {
      const [x0, z0] = poles[a], [x1, z1] = poles[b], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        glow.push({ g: ico(0.13, 0), c: 0xffd08a, p: [x0 + (x1 - x0) * t, 6.9 - Math.sin(t * Math.PI) * 1.5, z0 + (z1 - z0) * t] });
      }
    }

    // Ağaçlar, yol, şehir
    const greens = [0x4e6b3a, 0x5d7440, 0x6f7a3c, 0x89702f];
    for (let i = 0; i < 90; i++) {
      const a = rand(0, Math.PI * 2), r = rand(43, 74);
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.95, s = rand(0.8, 1.7);
      if (Math.abs(Math.hypot(x, z) - 58) < 5) continue;
      if (z > 24 && Math.abs(x) < 40) continue; // helikopterin önü açık kalsın
      p.push({ g: cyl(0.2, 0.3, 2.4, 5), c: 0x5a4030, p: [x, 1.2 * s, z], s });
      p.push({ g: ico(1.7, 0), c: pick(greens), p: [x, 3.4 * s, z], r: [rand(0, 3), rand(0, 3), 0], s });
      p.push({ g: ico(1.2, 0), c: pick(greens), p: [x + rand(-0.7, 0.7), 4.7 * s, z + rand(-0.7, 0.7)], r: [rand(0, 3), rand(0, 3), 0], s });
    }
    p.push({ g: new THREE.RingGeometry(54, 62, 64), c: 0x5a5654, p: [0, -0.02, 0], r: [-Math.PI / 2, 0, 0] });
    p.push({ g: new THREE.RingGeometry(57.8, 58.2, 64), c: 0xd8c9a6, p: [0, 0, 0], r: [-Math.PI / 2, 0, 0] });
    const walls = [0xc9ab8d, 0xb58d74, 0xd8c3a5, 0xa67f6c, 0x9c9390, 0xc27f5c];
    for (let i = 0; i < 120; i++) {
      const a = rand(0, Math.PI * 2), r = 84 + rand(0, 90);
      const x = Math.cos(a) * r, z = Math.sin(a) * r, w = rand(8, 15), d = rand(8, 15), h = rand(7, 16) + (r - 84) * 0.16;
      const ry = -a + rand(-0.15, 0.15);
      p.push({ g: box(w, h, d), c: pick(walls), p: [x, h / 2, z], r: [0, ry, 0] });
      p.push({ g: box(w + 0.6, 0.5, d + 0.6), c: 0x9b4d38, p: [x, h, z], r: [0, ry, 0] });
      for (let y = 2.4; y < h - 1; y += 3) p.push({ g: box(w + 0.1, 1.1, d + 0.1), c: 0x5f564f, p: [x, y, z], r: [0, ry, 0] });
    }
    const m = new THREE.Mesh(merge(p), LAMB());
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    this.scene.add(new THREE.Mesh(merge(glow), new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 2.4, 1.6) })));
  }

  #signs() {
    const plane = (w, h, tex, x, y, z, ry, lit = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(lit, lit, lit) }));
      m.position.set(x, y, z); m.rotation.y = ry; this.scene.add(m); return m;
    };
    const label = (text, bg, fg) => canvasTexture(640, 128, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 96px ${FONT}`; g.fillText(text, w / 2, h / 2 + 6, w - 40);
    });
    const pal = [['#f1e4cb', '#7d2416'], ['#2f6f73', '#f7ecd6'], ['#e2a03a', '#33201a']];
    this.tents.forEach((t, i) => {
      const [bg, fg] = pal[i % 3];
      plane(6, 1.2, label(SIGNS[i], bg, fg), t.x - t.side * 3.4, 3.6, t.z + 1.6, -t.side * 0.75);
    });
    plane(4.6, 0.92, label('ÇAY  TOST  TOKEN', '#f1e4cb', '#24585c'), -17.2, 4.1, 23, 0);

    // LED ekran
    this.led = document.createElement('canvas');
    this.led.width = 1024; this.led.height = 432;
    this.ledTex = new THREE.CanvasTexture(this.led);
    this.ledTex.colorSpace = THREE.SRGBColorSpace;
    this.ledScreen = plane(17.8, 7.5, this.ledTex, 0, 5.9, -27.05, 0, 1.25);
    this.ledT = 0; this.ledI = 0;
    this.drawLed(LED[0]);
  }

  drawLed([big, small], alarm = false) {
    const g = this.led.getContext('2d'), w = 1024, h = 432;
    g.fillStyle = alarm ? '#a01c12' : '#123b40'; g.fillRect(0, 0, w, h);
    g.fillStyle = alarm ? '#7d130c' : '#0e3034';
    for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff1d2'; g.font = `800 190px ${FONT}`; g.fillText(big, w / 2, 175, w - 70);
    g.fillStyle = alarm ? '#ffd9c2' : '#ffb35c'; g.font = `600 78px ${FONT}`; g.fillText(small, w / 2, 330, w - 90);
    this.ledTex.needsUpdate = true;
  }

  #props() {
    const S = this.scene, bodies = this.bodies = [];
    const mon = merge([
      { g: box(0.95, 0.6, 0.08), c: 0x201e22, p: [0, 0.16, 0] },
      { g: box(0.08, 0.22, 0.08), c: 0x3b393e, p: [0, -0.22, 0] },
      { g: box(0.42, 0.05, 0.3), c: 0x3b393e, p: [0, -0.33, 0] },
    ]);
    const scr = merge([{ g: box(0.86, 0.5, 0.02), p: [0, 0.16, 0.05] }]);
    const chair = merge([
      { g: box(0.62, 0.1, 0.62), p: [0, 0, 0] }, { g: box(0.62, 0.7, 0.1), p: [0, 0.4, -0.28] },
      { g: cyl(0.05, 0.05, 0.55, 5), c: 0x55525a, p: [0, -0.32, 0] }, { g: box(0.6, 0.07, 0.12), c: 0x55525a, p: [0, -0.6, 0] }, { g: box(0.12, 0.07, 0.6), c: 0x55525a, p: [0, -0.6, 0] },
    ]);
    const bean = merge([{ g: ico(0.95, 1), s: [1, 0.62, 1] }, { g: ico(0.5, 1), p: [0, 0.42, -0.35], s: [1, 0.8, 0.8] }]);
    const cup = merge([{ g: cyl(0.16, 0.12, 0.36, 8), c: 0xf5efe2 }, { g: cyl(0.17, 0.17, 0.05, 8), c: 0x8a3a24, p: [0, 0.19, 0] }]);

    const add = (kind, x, y, z, ry, half, color) => bodies.push({
      kind, i: this.count[kind]++, awake: false, half, color,
      p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(), w: new THREE.Vector3(),
      q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
      home: [x, y, z, ry],
    });
    this.count = { mon: 0, chair: 0, bean: 0, cup: 0 };
    const chairs = [0xd9532f, 0x2f6f73, 0xe2a03a, 0xefe3cc, 0x5b5560];
    const screens = [0x7fe0d8, 0xffc06b, 0xff8d72, 0xbfe08a, 0xe9e2ff];
    for (const t of this.tables) {
      const lone = t === this.lone, n = lone ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const x = lone ? t.x : t.x + (i - 1) * 1.6 + rand(-0.12, 0.12), face = lone || i % 2 ? 0 : Math.PI;
        add('mon', x, TABLE_Y + 0.36, t.z + (face ? 0.2 : -0.2), face + rand(-0.2, 0.2), 0.36, new THREE.Color(pick(screens)));
        if (!lone) {
          add('chair', x + rand(-0.1, 0.1), 0.64, t.z + (face ? -1.35 : 1.35), face + Math.PI + rand(-0.6, 0.6), 0.4, new THREE.Color(pick(chairs)));
          add('cup', x + 0.7, TABLE_Y + 0.18, t.z + rand(-0.4, 0.4), 0, 0.17, new THREE.Color(0xffffff));
        }
      }
    }
    for (const [x, z] of [[-10, 15.5], [-8, 17.2], [-11.8, 17.8], [12.5, 17.5], [14.6, 16.4], [-1.5, -16], [1.4, -15.2], [21, 6.5], [-21, 7]]) add('bean', x, 0.55, z, rand(0, 6), 0.5, new THREE.Color(pick(chairs)));

    const c = this.count, o = { cast: true, receive: true, color: true };
    this.meshes = {
      mon: instanced(S, mon, LAMB(), c.mon, { cast: true }), chair: instanced(S, chair, LAMB(), c.chair, o),
      bean: instanced(S, bean, LAMB(), c.bean, o), cup: instanced(S, cup, LAMB(), c.cup, { cast: true }),
      scr: instanced(S, scr, new THREE.MeshBasicMaterial(), c.mon, { color: true }),
    };
    for (const b of bodies) {
      const mesh = b.kind === 'mon' ? this.meshes.scr : this.meshes[b.kind];
      if (mesh.instanceColor) b.color.multiplyScalar(b.kind === 'mon' ? 1.5 : 1).toArray(mesh.instanceColor.array, b.i * 3);
      this.#write(b);
    }
  }

  #write(b) {
    _m.compose(b.p, b.q, _one).toArray(this.meshes[b.kind].instanceMatrix.array, b.i * 16);
    this.meshes[b.kind].instanceMatrix.needsUpdate = true;
    if (b.kind === 'mon') {
      _m.toArray(this.meshes.scr.instanceMatrix.array, b.i * 16);
      this.meshes.scr.instanceMatrix.needsUpdate = true;
    }
  }

  // Yeni oyunda eşyaları yerine koyar.
  reset() {
    for (const b of this.bodies) {
      const [x, y, z, ry] = b.home;
      b.p.set(x, y, z); b.q.setFromAxisAngle(_up, ry); b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.awake = false;
      this.#write(b);
    }
  }

  // Noktaya yakın eşyaları savurur, savrulan sayısını döndürür.
  push(pt, radius, power) {
    let n = 0;
    for (const b of this.bodies) {
      const d2 = b.p.distanceToSquared(pt);
      if (d2 > radius * radius) continue;
      const f = power * (1 - Math.sqrt(d2) / radius * 0.6);
      _v.copy(b.p).sub(pt).setY(0).normalize();
      b.v.addScaledVector(_v, f * 0.6); b.v.y += f * rand(0.6, 1);
      b.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
      b.awake = true; n++;
    }
    return n;
  }

  // Işının masa yüzeyine çarptığı mesafe; çarpmazsa Infinity.
  hitTable(o, d) {
    if (d.y > -0.01) return Infinity;
    const t = (TABLE_Y - o.y) / d.y, x = o.x + d.x * t, z = o.z + d.z * t;
    for (const b of this.tables) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2) return t;
    return Infinity;
  }

  // Yürüyen kişiyi masanın dışına iter.
  avoid(p, r) {
    for (const b of this.tables) {
      const dx = p.x - b.x, dz = p.z - b.z, ox = b.w / 2 + r - Math.abs(dx), oz = b.d / 2 + r - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) p.x += Math.sign(dx) * ox; else p.z += (Math.sign(dz) || 1) * oz;
    }
    p.x = clamp(p.x, -36, 36);
  }

  update(dt, alarm) {
    for (const b of this.bodies) {
      if (!b.awake) continue;
      const floor = Math.max(groundY(b.p.x, b.p.z), 0);
      if (stepBody(b, dt, floor, b.half * 0.8, 0.4)) b.awake = false;
      this.#write(b);
    }
    this.ledT += dt;
    if (alarm !== this.ledAlarm) { this.ledAlarm = alarm; this.ledT = 99; }
    if (this.ledT > 3.4) {
      this.ledT = 0; this.ledI++;
      this.drawLed(alarm ? pick([['LÜTFEN SAKİN', 'Prompt yazmaya devam edin'], ['HELİKOPTER', 'temaya dahil değildir'], ['CTRL + Z', 'çalışmıyor']]) : LED[this.ledI % LED.length], alarm);
    }
  }
}

const _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
