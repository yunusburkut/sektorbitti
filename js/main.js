import * as THREE from 'three';
import { clamp, damp, rand, pick, bag } from './util.js';
import * as L from './lines.js';
import { World, FONT } from './world.js';
import { Crowd } from './crowd.js';
import { Fx } from './fx.js';
import { Rig } from './rig.js';
import { Post } from './post.js';
import { Sound } from './audio.js';
import { Ui, num } from './ui.js';

// ---- Denge ayarları ----
const RATE = 16, RAGE_RATE = 30;          // saniyedeki mermi
const HEAT = 0.0135, COOL = 0.55;         // mermi başına ısı, saniyede soğuma
const RAGE_TIME = 8, RAGE_KILL = 2.1;     // öfke süresi, vurma başına dolan yüzde
const COMBO_TIME = 1.7;
const CROWD = 105;                        // sahnede tutulan kişi sayısı
const KINDS = {
  vibe: { damage: 5, points: 250, stamp: 'Yayınlandı', toast: 'Mağazaya 1 oyun daha düştü' },
  know: { damage: 4, points: 300, stamp: 'Thread açtı', toast: 'Üstat 14 tweet’lik thread açtı' },
  guru: { damage: 9, points: 900, stamp: 'Kurs satıldı', toast: 'Bir kurs daha satıldı' },
  boss: { damage: 10, points: 6000, stamp: 'Yeni çağ', toast: 'Kurucu yeni çağ başlattı' },
};
const quotaOf = (w) => 45 + (w - 1) * 24;
const talkersOf = (w) => Math.min(2 + w * 1.1, 12);
const talkTime = (w) => Math.max(4, 8.6 - w * 0.4);

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const store = { get: () => { try { return +localStorage.getItem('sektor-bitti-rekor') || 0; } catch { return 0; } }, set: (v) => { try { localStorage.setItem('sektor-bitti-rekor', v); } catch { /* gizli sekme */ } } };

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('fail').hidden = false; throw e; }
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

// Zemin ve tabela yazıları canvas'a çizildiği için önce font gelmeli; gelmezse yedek fontla devam.
await Promise.race([Promise.all([document.fonts.load(`800 40px ${FONT}`, 'JAMğşİ'), document.fonts.load(`600 40px ${FONT}`, 'JAMğşİ')]).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);

const scene = new THREE.Scene();
const world = new World(scene), crowd = new Crowd(scene, world), fx = new Fx(scene), rig = new Rig(scene);
const post = new Post(renderer), sound = new Sound(), ui = new Ui();
const say = { vibe: bag(L.TALK), know: bag(L.KNOW), guru: bag(L.GURU), boss: bag(L.BOSS), last: bag(L.LAST), knowLast: bag(L.KNOW_LAST), real: bag(L.REAL) };
const title = { vibe: () => pick(L.TITLES), know: () => pick(L.KNOW_TITLES), guru: () => 'Kurs satan abi', boss: () => 'Vizyoner Kurucu' };

const G = { best: store.get() };
const input = { x: 0, y: -0.1, fire: false, left: false, right: false, touchId: null };
const aim = { x: 0, y: 0 }, target = new THREE.Vector3(), ray = new THREE.Raycaster();
const bullets = Array.from({ length: 64 }, () => ({ on: false, t: 0, o: new THREE.Vector3(), d: new THREE.Vector3(), max: 0, boom: false }));
let state = 'load', time = 0, spin = 0, fireAcc = 0, usta = null, intro = null, slow = 1;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _col = new THREE.Color();
const MIST = new THREE.Color(0xfff1d2), WOOD = new THREE.Color(0xc79a63);

function setState(s) { state = s; ui.screen(s); }

function fill() {
  crowd.clear();
  for (let i = 0; i < CROWD; i++) crowd.spawn(Math.random() < 0.2 ? 'know' : 'vibe', { edge: false, stage: i < 7 });
  for (let i = 0; i < 60; i++) crowd.update(0.1, rig.root.position); // herkes yerine dağılsın
  usta = crowd.spawn('usta');
}

function reset() {
  Object.assign(G, { score: 0, kills: 0, cut: 0, published: 0, combo: 0, comboT: 0, maxCombo: 0, sector: 100, rage: 0, raging: 0, heat: 0, jam: 0, wave: 0, quota: 0, down: 0, rest: 0, talkT: 0, realT: 6, boss: null, over: 0, said: {}, replies: [] });
  ui.clear(); fx.clear(); world.reset(); fill();
  for (const b of bullets) b.on = false;
}

function radio(key, once = false) {
  if (once && G.said[key]) return;
  G.said[key] = 1;
  ui.radio(...pick(L.RADIO[key])); sound.play('radio', 0.8);
}

function begin() {
  sound.start(); sound.level = 0; reset();
  intro = { t: 0, i: -1 }; rig.approach = 1; rig.angle = -0.75; rig.sweep = 1;
  setState('intro');
}

function action() { intro = null; $('radio').classList.remove('show'); sound.level = 1; setState('play'); nextWave(); }

function nextWave() {
  G.wave++; G.down = 0; G.quota = quotaOf(G.wave); G.rest = 2.2;
  const bossWave = G.wave % 3 === 0, name = G.wave <= L.WAVES.length ? L.WAVES[G.wave - 1] : pick(L.WAVES);
  ui.banner(`Dalga ${G.wave}`, name);
  if (G.wave > 1) G.sector = Math.min(100, G.sector + 18);
  if (bossWave) {
    G.boss = crowd.spawn('boss');
    if (G.boss) { G.boss.hp = G.boss.maxHp = 80 + G.wave * 22; }
    setTimeout(() => state === 'play' && radio('boss'), 1200); sound.play('roar', 0.9);
  }
}

function gameOver() {
  G.sector = 0; setState('over'); sound.level = 0; sound.play('boom', 1); sound.play('roar', 0.8, 0.7);
  input.fire = false; G.raging = 0; ui.clear();
  const record = G.score > G.best;
  if (record) { G.best = G.score; store.set(G.score); }
  $('rank').textContent = L.RANKS.filter(([s]) => G.score >= s).pop()[1];
  $('final').textContent = `${num(G.score)} puan`;
  const small = document.createElement('small'); small.textContent = record ? 'Yeni rekor' : `Rekor ${num(G.best)}`; $('final').append(small);
  $('stats').replaceChildren(...[['susturulan', G.kills], ['yarım kalan cümle', G.cut], ['yayına kaçan', G.published], ['en uzun kombo', G.maxCombo], ['dalga', G.wave]].map(([k, v]) => {
    const d = document.createElement('div'), t = document.createElement('dt'), n = document.createElement('dd'); t.textContent = k; n.textContent = num(v); d.append(t, n); return d;
  }));
  $('again').focus({ preventScroll: true });
}

// ---- Konuşanlar ----
function screenOf(p, out) { crowd.headOf(p, out).project(rig.cam); return out; }

function talk(p) {
  const life = (p.kind === 'boss' ? 8.5 : talkTime(G.wave) * (p.kind === 'guru' ? 1.25 : 1)) * rand(0.9, 1.15);
  p.talk = true; p.fear = 0;
  if (p.state === 'panic') p.state = 'idle';
  p.bubble = ui.bubble(p.kind, title[p.kind](), say[p.kind](), p, life);
  sound.play('pop', 0.6, p.kind === 'know' ? 0.7 : 1);
  if (p.kind === 'know') radio('know', true);
}

function talkers(dt) {
  const talking = crowd.people.filter((p) => p.talk && p.state !== 'dead');
  G.talkT -= dt;
  if (G.talkT < 0 && talking.length < Math.min(talkersOf(G.wave), innerWidth < 640 ? 6 : 99)) {
    G.talkT = rand(0.35, 1.3) * Math.max(0.45, 1.25 - G.wave * 0.09);
    // Sadece oyuncunun nişan alabileceği kişiler konuşur.
    const free = crowd.people.filter((p) => { if (!crowd.isTarget(p) || p.talk || p.kind === 'boss') return false; screenOf(p, _a); return Math.abs(_a.x) < 1.05 && Math.abs(_a.y) < 0.9 && _a.z < 1; });
    const p = pick(free);
    if (p) {
      talk(p);
      // Üstat, yakındaki vibe coder'a laf yetiştirir.
      const near = p.kind === 'vibe' && Math.random() < 0.5 && free.filter((q) => q.kind === 'know' && !q.talk).sort((x, y) => x.pos.distanceToSquared(p.pos) - y.pos.distanceToSquared(p.pos))[0];
      if (near) G.replies.push({ p: near, t: 1.1 });
    }
  }
  G.replies = G.replies.filter((r) => { if ((r.t -= dt) > 0) return true; if (crowd.isTarget(r.p) && !r.p.talk) talk(r.p); return false; });
  if (G.boss && !G.boss.talk && G.rest <= 0) talk(G.boss);

  for (const p of talking) {
    const b = p.bubble; b.t += dt * slow;
    const k = b.t / b.life;
    b.fill.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`;
    if (k > 0.68 && !b.late) { b.late = true; b.root.classList.add('late'); }
    if (k < 1) continue;
    const K = KINDS[p.kind];
    p.talk = false; ui.end(b, 'out', K.stamp); G.published++; G.sector -= K.damage;
    ui.toast(K.toast); ui.pulse('sector', 'hurt'); post.u.hurt.value = 1; sound.play('publish', 0.9);
    if (G.published === 1 || Math.random() < 0.12) radio('published');
    if (G.sector < 32) radio('low', true);
    if (G.sector <= 0) { gameOver(); return; }
  }
  G.realT -= dt;
  if (G.realT < 0 && usta && !ui.list.some((b) => b.kind === 'real')) { G.realT = rand(14, 24); ustaSays(); }
  for (const b of ui.list) if (b.kind === 'real' && b.state === 'on' && (b.t += dt) > b.life) ui.end(b, 'drop');
}

function ustaSays() { ui.bubble('real', 'Gerçek geliştirici', say.real(), usta, 3.4); }

// ---- Vurma ----
function kill(p, dir, shatter) {
  const wasTalking = p.talk, K = KINDS[p.kind], boss = p.kind === 'boss';
  crowd.headOf(p, _c); _c.y -= p.scale;
  crowd.kill(p, dir, boss ? 5 : rand(4, 8), shatter || boss || p.kind === 'guru');
  fx.burst(_c, p.color, boss ? 90 : shatter ? 14 : 9, boss ? 11 : 4.5, boss ? 0.42 : 0.15);
  G.kills++; G.down++; G.combo++; G.comboT = COMBO_TIME; G.maxCombo = Math.max(G.maxCombo, G.combo);
  const mult = Math.min(10, 1 + Math.floor(G.combo / 6));
  G.score += (wasTalking || boss ? K.points : 100) * mult;
  if (!G.raging) { const was = G.rage; G.rage = Math.min(100, G.rage + RAGE_KILL * (wasTalking ? 2 : 1) * (p.kind === 'guru' ? 4 : 1)); if (was < 100 && G.rage === 100) sound.play('ding', 1); }
  const pan = _b.copy(_c).project(rig.cam).x;
  sound.play('hit', 0.75, 1, 0.03, pan); sound.play('yelp', wasTalking ? 0.85 : 0.5, boss ? 0.45 : p.kind === 'guru' ? 0.7 : 1, wasTalking ? 0 : 0.11, pan);
  if (wasTalking) { ui.end(p.bubble, 'cut'); G.cut++; sound.play('snap', 0.8); if (!boss) G.sector = Math.min(100, G.sector + 1.2); }
  else if (Math.random() < 0.2 && ui.list.filter((b) => b.kind === 'last').length < 4) {
    const b = ui.bubble('last', '', p.kind === 'know' ? say.knowLast() : say.last(), null, 1.5); b.p = _c.clone(); b.p.y += p.scale * 1.4;
  }
  if (boss) { G.boss = null; radio('bossDown'); fx.explode(p.pos, 7); sound.play('boom', 1); rig.shake(0.9); crowd.scare(p.pos, 22); }
}

function hurt(p, n, dir, shatter) {
  p.hp -= n; p.stagger = 1;
  if (p.kind === 'boss' && p.bubble && p.talk) p.bubble.card.querySelector('b').textContent = `Vizyoner Kurucu  %${Math.max(0, Math.ceil(p.hp / p.maxHp * 100))}`;
  if (p.hp <= 0) { kill(p, dir, shatter); return true; }
  fx.burst(crowd.headOf(p, _c).setY(_c.y - p.scale), p.color, 3, 3, 0.11); sound.play('hit', 0.4, 1.3, 0.05);
  return false;
}

function impact(b) {
  b.on = false;
  const hits = crowd.raycast(b.o, b.d, b.max, touch ? 0.34 : 0.22);
  let end = b.max, n = 0;
  for (const h of hits) {
    if (h.p === usta) {
      sound.play('ding', 0.5, 1.6, 0.12); fx.burst(_a.copy(b.o).addScaledVector(b.d, h.t), MIST, 3, 5, 0.07); radio('usta', true);
      if (!ui.list.some((x) => x.kind === 'real')) ustaSays();
      end = h.t; n = 9; break;
    }
    ui.pulse('hitmark', 'on'); hurt(h.p, 1, b.d, b.boom); end = h.t;
    if (++n >= 2 || h.p.kind === 'boss') break; // mermi en çok iki kişi deler
  }
  if (n >= 2) { if (!b.boom) { crowd.scare(_a.copy(b.o).addScaledVector(b.d, end), 7); return; } } else end = b.max;
  _a.copy(b.o).addScaledVector(b.d, end); _a.y = Math.max(0.05, _a.y);
  if (b.max > 150) return;
  crowd.scare(_a, b.boom ? 11 : 7);
  if (b.boom) {
    const at = _a.clone();
    fx.explode(at, 2.4); sound.play('boom', 0.4, 1.3, 0.07); rig.shake(0.09); world.push(at, 3.2, 9);
    for (const p of crowd.near(at, 2.5)) hurt(p, p.kind === 'boss' ? 1.5 : 3, _b.copy(p.pos).sub(at).setY(0).normalize().clone(), true);
  } else {
    if (b.table) fx.burst(_a, WOOD, 4, 4, 0.13); else fx.dust(_a);
    sound.play('dirt', 0.45, 1, 0.045);
    if (world.push(_a, 0.95, 7)) sound.play('snap', 0.35, 1.7, 0.05);
  }
}

function shoot(raging) {
  const b = bullets.find((x) => !x.on) ?? bullets[0], spread = 0.007 + G.heat * 0.011 + (raging ? 0.012 : 0);
  ray.setFromCamera(aim, rig.cam);
  b.o.copy(ray.ray.origin); b.d.copy(ray.ray.direction).add(_a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize();
  const ground = b.d.y < -0.02 ? -b.o.y / b.d.y : 220, table = world.hitTable(b.o, b.d);
  b.max = Math.min(ground, table, 220); b.table = table < ground; b.boom = raging; b.on = true;
  rig.muzzle(_b); b.t = fx.tracer(_b, _a.copy(b.o).addScaledVector(b.d, b.max));
  fx.shell(rig.ejector(_b), _a.set(rand(1.6, 2.6), rand(0.7, 1.5), rand(0, 0.5)).applyQuaternion(rig.root.quaternion));
  rig.shake(raging ? 0.12 : 0.075); sound.play('shot', raging ? 0.62 : 0.5, raging ? 0.86 : 1);
  if (Math.random() < 0.2) sound.play('glass', 0.5);
}

function weapon(dt) {
  const raging = G.raging > 0, want = input.fire && G.jam <= 0;
  spin = damp(spin, want ? 1 : 0, want ? 11 : 3.5, dt); sound.whir(spin);
  if (G.jam > 0) { G.jam -= dt; G.heat = Math.max(0, G.heat - dt * 0.62); if (G.jam <= 0) sound.play('ding', 0.4, 0.6); }
  const firing = want && spin > 0.55;
  if (firing) {
    fireAcc += dt * (raging ? RAGE_RATE : RATE);
    while (fireAcc >= 1) {
      fireAcc--; shoot(raging);
      G.heat = raging ? G.heat * 0.9 : G.heat + HEAT;
      if (G.heat >= 1) { G.jam = 1.5; sound.play('jam', 1); radio('overheat', G.wave > 1); fireAcc = 0; break; }
    }
  } else { fireAcc = 0.9; G.heat = Math.max(0, G.heat - COOL * dt); }
  return firing;
}

function rage() {
  if (state !== 'play' || G.rage < 100 || G.raging > 0) return;
  G.raging = RAGE_TIME; G.jam = 0; G.heat = 0; sound.level = 2; sound.play('roar', 1); rig.shake(0.8);
  ui.banner('Gözün döndü', 'patlayıcı mermi, ısınma yok'); radio('rage');
}

function play(dt) {
  const real = dt;
  G.rest -= dt;
  if (G.raging > 0) {
    G.raging -= real; G.rage = Math.max(0, G.raging / RAGE_TIME * 100); G.beat = (G.beat ?? 0) - real;
    if (G.beat < 0) { G.beat = 0.62; sound.play('heart', 1); }
    if (G.raging <= 0) { G.rage = 0; sound.level = 1; }
  }
  if (G.comboT > 0 && (G.comboT -= real) <= 0) G.combo = 0;
  if (G.rest <= 0) talkers(dt);
  if (state !== 'play') return;
  if (crowd.alive < CROWD + 1) {
    const guru = G.wave >= 2 && Math.random() < 0.02 + G.wave * 0.006 && crowd.people.filter((p) => p.kind === 'guru' && crowd.isTarget(p)).length < 1 + G.wave / 3;
    crowd.spawn(guru ? 'guru' : Math.random() < 0.2 ? 'know' : 'vibe');
  }
  if (G.down >= G.quota && !G.boss) nextWave();

  ui.text('points', num(G.score)); ui.text('combo', G.combo > 5 ? `${G.combo} kombo  x${Math.min(10, 1 + Math.floor(G.combo / 6))}` : '');
  ui.text('sectorpct', `%${Math.max(0, Math.ceil(G.sector))}`); ui.bar('sectorbar', clamp(G.sector / 100, 0, 1)); ui.flag('sector', 'low', G.sector < 35);
  ui.text('wavename', `Dalga ${G.wave}`); ui.text('quota', G.boss && G.down >= G.quota ? 'Kurucuyu indir' : `${Math.min(G.down, G.quota)} / ${G.quota}`);
  const ready = G.rage >= 100 && G.raging <= 0;
  ui.bar('ragebar', G.rage / 100); ui.flag('rage', 'ready', ready);
  ui.text('ragetext', G.raging > 0 ? 'Gözün döndü!' : ready ? (touch ? 'Dokun: gözün dönsün' : 'Boşluk: gözün dönsün') : 'Göz dönmesi');
}

function introStep(dt) {
  intro.t += dt; rig.approach = (1 - clamp(intro.t / 8.6, 0, 1)) ** 1.6;
  const i = Math.floor((intro.t - 0.7) / 2);
  if (i !== intro.i && i >= 0) { intro.i = i; if (i >= L.INTRO.length) { action(); return; } ui.radio(...L.INTRO[i]); sound.play('radio', 0.8); }
}

// ---- Döngü ----
const head = (b) => {
  if (b.p) _a.copy(b.p); else crowd.headOf(b.person, _a);
  const d = _a.distanceTo(rig.root.position); _a.project(rig.cam);
  const f = _a.z > 1 ? -1 : 1;
  return { x: (_a.x * f * 0.5 + 0.5) * ui.W, y: (-_a.y * f * 0.5 + 0.5) * ui.H, scale: b.kind === 'boss' ? 1 : clamp(30 / d, 0.78, 1.12) };
};

let last = performance.now(), slowFrames = 0, frames = 0, ratio = Math.min(devicePixelRatio, 1.75);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  post.resize(Math.round(w * ratio), Math.round(h * ratio)); rig.resize(w / h); ui.W = w; ui.H = h;
}

// Kare süresi 24 ms'yi aşarsa önce çözünürlük, en son gölge düşer.
function adapt(ms) {
  frames++; if (ms > 24) slowFrames++;
  if (frames < 90) return;
  if (slowFrames > 55) { if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); resize(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; world.sun.castShadow = false; } }
  frames = slowFrames = 0;
}

function step(dt) {
  time += dt;
  if (state === 'intro') introStep(dt);
  if (state === 'menu' || state === 'over') { rig.approach = damp(rig.approach, 0.16, 1, dt); aim.x = damp(aim.x, Math.sin(time * 0.2) * 0.3, 2, dt); aim.y = damp(aim.y, state === 'menu' ? 0.25 : 0, 2, dt); }
  else { aim.x = damp(aim.x, input.x, 32, dt); aim.y = damp(aim.y, state === 'intro' ? 0.1 : input.y, 32, dt); }
  let firing = false;
  const raging = state === 'play' && G.raging > 0;
  slow = damp(slow, raging ? 0.5 : 1, 6, dt);
  if (state === 'play') { play(dt); if (state === 'play') firing = weapon(dt); }
  else { spin = damp(spin, 0, 4, dt); sound.whir(spin); }

  ray.setFromCamera(aim, rig.cam); ray.ray.at(38, target);
  rig.update(dt, time, { aim, steer: state === 'play' ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0, target, spin, firing, heat: G.heat ?? 0, rage: raging, calm });
  for (const b of bullets) if (b.on && (b.t -= dt) <= 0) impact(b);
  const sim = dt * slow;
  crowd.update(sim, rig.root.position); world.update(sim, state === 'play'); fx.update(sim, dt);
  ui.layout(dt, head); ui.update(dt);
  if (state === 'play') ui.cross((aim.x + 1) / 2 * ui.W, (1 - aim.y) / 2 * ui.H, G.heat, G.heat + (firing ? 0.3 : 0), G.jam > 0 || G.heat > 0.75);
  post.u.rage.value = damp(post.u.rage.value, raging ? 1 : 0, raging ? 9 : 3, dt); post.u.hurt.value = damp(post.u.hurt.value, 0, 3.5, dt);
  post.u.time.value = time % 10; post.u.pulse.value = 0.5 + 0.5 * Math.sin(time * 10);
}

function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last; last = now;
  if (state === 'pause') return;
  step(Math.min(ms / 1000, 0.05));
  post.render(scene, rig.cam);
  if (document.hasFocus() && ms < 200) adapt(ms);
}

crowd.onDissolve = (p) => { _a.copy(p.broken ? p.pieces[0].p : p.body.p); _col.copy(p.color); for (let i = 0; i < 4; i++) fx.cube(_a, _col, 1.6, 0.13); };

// ---- Girdi ----
function pause(on) {
  if (on && state === 'play') { input.fire = input.left = input.right = false; setState('pause'); sound.suspend(true); $('resume').focus({ preventScroll: true }); }
  else if (!on && state === 'pause') { sound.suspend(false); setState('play'); }
}
const point = (e, lift = 0) => { input.x = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); input.y = clamp(1 - (e.clientY - lift) / innerHeight * 2, -1, 1); };
addEventListener('pointerdown', (e) => {
  if (state !== 'play' || e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
  if (e.pointerType !== 'mouse') { if (input.touchId !== null) return; input.touchId = e.pointerId; }
  point(e, e.pointerType === 'mouse' ? 0 : 74); input.fire = true;
});
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') { if (e.pointerId === input.touchId) point(e, 74); return; }
  point(e);
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => {
  if (e.pointerType !== 'mouse') { if (e.pointerId !== input.touchId) return; input.touchId = null; }
  input.fire = false;
});
const KEYS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
addEventListener('keydown', (e) => {
  if (KEYS[e.code]) input[KEYS[e.code]] = true;
  if (e.code === 'Space' && state === 'play') { e.preventDefault(); rage(); }
  if (e.code === 'Space' && state === 'intro' && !e.repeat) { e.preventDefault(); action(); }
  if (e.code === 'Escape' && !e.repeat) pause(state === 'play');
  if (e.code === 'KeyM' && !e.repeat) $('mute').click();
});
addEventListener('keyup', (e) => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => pause(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
addEventListener('resize', resize);
$('play').onclick = begin; $('again').onclick = begin; $('skip').onclick = () => state === 'intro' && action();
$('resume').onclick = () => pause(false); $('rage').onclick = (e) => { e.currentTarget.blur(); rage(); };
$('quit').onclick = () => { sound.suspend(false); sound.level = 0; reset(); setState('menu'); };
$('mute').onclick = (e) => { const m = !sound.muted; sound.setMuted(m); e.currentTarget.setAttribute('aria-pressed', m); e.currentTarget.setAttribute('aria-label', m ? 'Sesi aç' : 'Sesi kapat'); e.currentTarget.blur(); };
$('share').onclick = async () => {
  const text = `Sektör Bitti: ${num(G.score)} puan. ${num(G.kills)} kişiyi susturdum, ${num(G.published)} oyun yine de yayınlandı. Rütbem: ${$('rank').textContent}.`;
  let ok = true;
  try { await navigator.clipboard.writeText(text); } catch {
    // itch.io gibi iframe'lerde clipboard API kapalı olabilir; eski yol orada da çalışır.
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
    ok = document.execCommand('copy'); t.remove();
  }
  $('share').textContent = ok ? 'Kopyalandı' : 'Kopyalanamadı';
  setTimeout(() => { $('share').textContent = 'Sonucu kopyala'; }, 1600);
};
if (touch) $('keys').innerHTML = '<li><kbd>Basılı tut</kbd> tara</li><li><kbd>Kırmızı çubuk</kbd> dolunca dokun, gözün dönsün</li>';

if (location.hash === '#test') window.sektor = { G, crowd, rig, ui, input, sound, step, renderer, state: () => state, render: () => post.render(scene, rig.cam) };
rig.approach = 0.16; resize(); reset(); setState('menu');
requestAnimationFrame((t) => { last = t; frame(t); });
