import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (list) => list[(Math.random() * list.length) | 0];

// Liste bitmeden aynı repliği tekrar vermeyen torba.
export function bag(list) {
  let left = [];
  return () => {
    if (!left.length) {
      left = list.slice();
      for (let i = left.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [left[i], left[j]] = [left[j], left[i]];
      }
    }
    return left.pop();
  };
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

// Parçaları köşe renkli tek geometride birleştirir: tek draw call.
// parça: { g: geometry, c: renk, p: [x,y,z], r: [x,y,z], s: [x,y,z] | sayı }
export function merge(parts) {
  const pos = [], nor = [], col = [];
  for (const { g, c = 0xffffff, p = [0, 0, 0], r = [0, 0, 0], s = 1 } of parts) {
    const n = g.index ? g.toNonIndexed() : g.clone();
    _s.set(...(typeof s === 'number' ? [s, s, s] : s));
    n.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s));
    n.computeVertexNormals();
    _c.set(c);
    const a = n.attributes.position.array, b = n.attributes.normal.array;
    for (let i = 0; i < a.length; i += 3) {
      pos.push(a[i], a[i + 1], a[i + 2]);
      nor.push(b[i], b[i + 1], b[i + 2]);
      col.push(_c.r, _c.g, _c.b);
    }
    n.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function instanced(scene, geo, mat, count, { cast = false, receive = false, color = false } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.frustumCulled = false;
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.instanceMatrix.array.fill(0);
  if (color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  scene.add(m);
  return m;
}

// Basit katı cisim adımı: yerçekimi, zeminde sekme, dönme. true dönerse cisim durdu.
const _dq = new THREE.Quaternion(), _ax = new THREE.Vector3();
export function stepBody(b, dt, floor, half, bounce = 0.35) {
  b.v.y -= 24 * dt;
  b.p.addScaledVector(b.v, dt);
  const spin = b.w.length();
  if (spin > 0.01) {
    b.q.premultiply(_dq.setFromAxisAngle(_ax.copy(b.w).divideScalar(spin), spin * dt)).normalize();
  }
  if (b.p.y < floor + half) {
    b.p.y = floor + half;
    if (b.v.y < 0) b.v.y *= -bounce;
    b.v.x *= 0.62; b.v.z *= 0.62;
    b.w.multiplyScalar(0.5);
    return b.v.lengthSq() < 0.6;
  }
  return false;
}
