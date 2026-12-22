'use strict';
// Jazda po Grodzisku. Układ: metry, x = wschód, z = południe, (0,0) = środek wsi Grodzisk.
{
const $ = id => document.getElementById(id);
const T = THREE, {sin, cos, abs, min, max, hypot, floor, round, atan2, sqrt, exp, PI, sign} = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const los = n => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };   // stała "losowość" z numeru
const KAWALEK = 600, KOM = 10;             // bok kawałka mapy, komórka siatki kolizji
const RODZAJE = [                          // szerokość drogi, prędkość liczona do trasy (m/s)
  {w: 7, v: 20}, {w: 5.8, v: 18}, {w: 4.8, v: 15}, {w: 4.8, v: 11}, {w: 3.6, v: 6}, {w: 3, v: 5}, {w: 1.8, v: 0}];
let M, ZASIEG = 1500;

/* ---------- teren ---------- */
let X0, Z0, NX, NZ, CELL, KN;
function wys(x, z) {                       // ta sama siatka trójkątów co w narysowanym terenie
  const u = clamp((x - X0) / CELL, 0, NX - 1.001), v = clamp((z - Z0) / CELL, 0, NZ - 1.001);
  const i = floor(u), j = floor(v), f = u - i, g = v - j, W = M.wysokosci;
  const b = W[j][i + 1], c = W[j + 1][i];
  return (f + g < 1 ? W[j][i] * (1 - f - g) + b * f + c * g : W[j + 1][i + 1] * (f + g - 1) + c * (1 - f) + b * (1 - g)) / 10;
}

/* ---------- scena ---------- */
const plotno = $('scena');
const rend = new T.WebGLRenderer({canvas: plotno, antialias: true, powerPreference: 'high-performance'});
let gestosc = min(devicePixelRatio || 1, 1.75);
const scena = new T.Scene(), MGLA = new T.Color('#cfe2e6');
scena.fog = new T.Fog(MGLA, 350, ZASIEG);
const kam = new T.PerspectiveCamera(62, 1, .35, 4000);
scena.add(new T.HemisphereLight('#dceeff', '#8a8456', 1.9));
const slonce = new T.DirectionalLight('#ffe9c0', 2.3); slonce.position.set(-.6, .75, .45); scena.add(slonce);
function rozmiar() {
  const w = innerWidth, h = innerHeight;
  rend.setPixelRatio(gestosc); rend.setSize(w, h, false);
  kam.aspect = w / h; kam.fov = w < h ? 74 : 58; kam.updateProjectionMatrix();
}
addEventListener('resize', rozmiar); rozmiar();

const niebo = new T.Group(); scena.add(niebo);
{
  const g = new T.SphereGeometry(3000, 24, 16), c = [], a = new T.Color('#4d9fd6'), k = new T.Color();
  for (let i = 0; i < g.attributes.position.count; i++) {
    const t = clamp(g.attributes.position.getY(i) / 3000 * 2.2, 0, 1);
    k.copy(MGLA).lerp(a, t ** .7); c.push(k.r, k.g, k.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  niebo.add(new T.Mesh(g, new T.MeshBasicMaterial({vertexColors: true, side: T.BackSide, fog: false, depthWrite: false})));
  const cv = rysunek(256, 128, x => {
    for (let i = 0; i < 16; i++) {
      const px = 50 + los(i) * 156, r = 16 + los(i + 40) * 24, py = 84 - r * .6 - los(i + 9) * 14;
      const q = x.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, '#ffffffcc'); q.addColorStop(1, '#ffffff00');
      x.fillStyle = q; x.fillRect(0, 0, 256, 128);
    }
  });
  const m = new T.SpriteMaterial({map: tekstura(cv), fog: false, depthWrite: false, transparent: true});
  for (let i = 0; i < 16; i++) {
    const s = new T.Sprite(m), k = i / 16 * PI * 2 + los(i), d = 2300;
    s.position.set(cos(k) * d, 380 + los(i + 5) * 650, sin(k) * d);
    const r = 600 + los(i + 7) * 600; s.scale.set(r, r * .42, 1); niebo.add(s);
  }
}
function rysunek(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function tekstura(c, powt) {
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = min(4, rend.capabilities.getMaxAnisotropy());
  if (powt) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

/* ---------- budowanie siatek ---------- */
const BARWY = new Map();
const barwa = c => { let k = BARWY.get(c); if (!k) BARWY.set(c, k = new T.Color(c)); return k; };
class Siatka {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  tr(a, b, c, k, ua = PUSTE, ub = PUSTE, uc = PUSTE) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = c[0] - a[0], Y = c[1] - a[1], Z = c[2] - a[2];
    let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; const d = hypot(nx, ny, nz) || 1; nx /= d; ny /= d; nz /= d;
    this.p.push(...a, ...b, ...c); this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(k.r, k.g, k.b, k.r, k.g, k.b, k.r, k.g, k.b); this.u.push(...ua, ...ub, ...uc);
  }
  cz(a, b, c, d, k, u, v) {                // czworokąt a-b-c-d, opcjonalnie z oknami u × v
    if (u) { this.tr(a, b, c, k, [0, 0], [u, 0], [u, v]); this.tr(a, c, d, k, [0, 0], [u, v], [0, v]); }
    else { this.tr(a, b, c, k); this.tr(a, c, d, k); }
  }
  siatka(m) {
    const g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2);
    return new T.Mesh(g, m);
  }
}
const PUSTE = [.03, .03];
const matBud = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide, map: tekstura(rysunek(128, 128, x => {
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#f4f0e6'; x.fillRect(36, 26, 56, 62); x.fillStyle = '#33485a'; x.fillRect(41, 31, 46, 52);
  x.fillStyle = '#7796ab'; x.beginPath(); x.moveTo(41, 31); x.lineTo(70, 31); x.lineTo(41, 70); x.fill();
  x.fillStyle = '#f4f0e6'; x.fillRect(61, 31, 6, 52); x.fillStyle = '#b9b4a6'; x.fillRect(32, 88, 64, 5);
}), true)});
const matDrogi = new T.MeshLambertMaterial({vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4});
const matPasy = new T.MeshLambertMaterial({color: '#eceae0', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8});
const matDrz = new T.MeshLambertMaterial({vertexColors: true, flatShading: true});

function bryla(g, k) {                     // jednobarwna bryła bez indeksów
  g = g.index ? g.toNonIndexed() : g; const c = [], b = barwa(k);
  for (let i = 0; i < g.attributes.position.count; i++) c.push(b.r, b.g, b.b);
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
}
function zlacz(l) {
  const g = new T.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    const a = []; for (const q of l) for (const v of q.attributes[k].array) a.push(v);
    g.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  }
  return g;
}
const DRZEWA = [
  zlacz([bryla(new T.CylinderGeometry(.14, .22, 3, 5).translate(0, 1.5, 0), '#8a5a3a'), bryla(new T.ConeGeometry(2.1, 5, 7).translate(0, 5, 0), '#2f6b3d'), bryla(new T.ConeGeometry(1.5, 4, 7).translate(0, 7.8, 0), '#3b7d48')]),
  zlacz([bryla(new T.CylinderGeometry(.16, .26, 3.4, 5).translate(0, 1.7, 0), '#6e5138'), bryla(new T.IcosahedronGeometry(2.5, 0).scale(1, 1.1, 1).translate(0, 5.2, 0), '#5c9440'), bryla(new T.IcosahedronGeometry(1.7, 0).translate(1.1, 6.9, .5), '#6ca44a')]),
  zlacz([bryla(new T.CylinderGeometry(.1, .16, 5, 5).translate(0, 2.5, 0), '#e9e6dc'), bryla(new T.IcosahedronGeometry(1.7, 0).scale(1, 1.8, 1).translate(0, 6.2, 0), '#8ab356')])];

/* ---------- drogi: gęste punkty, graf, wyszukiwanie ---------- */
const drogi = [], wezly = [], drogiKom = new Map(), odcinki = new Map(), klucz = (i, j) => i * 100003 + j;
const doMapy = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
const nrK = (x, z) => klucz(clamp(floor((x - X0) / KAWALEK), 0, KN - 1), clamp(floor((z - Z0) / KAWALEK), 0, KN - 1));
function przygotujDrogi() {
  M.wezly.forEach(([x, z]) => wezly.push({x, z, kr: [], w: 0, a: 0, t: 9}));
  M.drogi.forEach(([t, asf, nazwa, a, b, q], nr) => {
    const pk = []; let dl = 0;
    for (let i = 0; i + 1 < q.length; i += 2) {
      const x = q[i] / 10, z = q[i + 1] / 10, o = pk[pk.length - 1];
      if (o) { const d = hypot(x - o.x, z - o.z), n = Math.ceil(d / 6); if (d < .05) continue;
        for (let k = 1; k <= n; k++) pk.push({x: o.x + (x - o.x) * k / n, z: o.z + (z - o.z) * k / n, s: dl + d * k / n}); dl += d;
      } else pk.push({x, z, s: 0});
    }
    if (pk.length < 2) return;
    const e = {nr, t, asf, nazwa, a, b, pk, dl, w: RODZAJE[t].w / 2, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9};
    drogi.push(e);
    pk.forEach((p, i) => {
      const o = pk[max(0, i - 1)], n = pk[min(pk.length - 1, i + 1)], d = hypot(n.x - o.x, n.z - o.z) || 1;
      p.nx = -(n.z - o.z) / d; p.nz = (n.x - o.x) / d;           // w prawo od kierunku jazdy
      e.x0 = min(e.x0, p.x); e.x1 = max(e.x1, p.x); e.z0 = min(e.z0, p.z); e.z1 = max(e.z1, p.z);
      if (!i) return;
      doMapy(odcinki, nrK((o.x + p.x) / 2, (o.z + p.z) / 2), [e, i]);
      for (let u = floor((min(o.x, p.x) - 12) / 20); u <= floor((max(o.x, p.x) + 12) / 20); u++)
        for (let v = floor((min(o.z, p.z) - 12) / 20); v <= floor((max(o.z, p.z) + 12) / 20); v++) doMapy(drogiKom, klucz(u, v), [e, i]);
    });
    for (const [n, m] of [[a, b], [b, a]]) {
      const w = wezly[n]; if (e.w > w.w || asf > w.a) { w.w = max(w.w, e.w); } w.a = max(w.a, asf); w.t = min(w.t, t);
      if (t < 6) w.kr.push([e, m]);
    }
  });
}
function rzut(e, i, x, z) {
  const a = e.pk[i - 1], b = e.pk[i], dx = b.x - a.x, dz = b.z - a.z;
  const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1), px = a.x + dx * t, pz = a.z + dz * t;
  return {e, i, d: hypot(x - px, z - pz), x: px, z: pz, s: a.s + (b.s - a.s) * t};
}
function droga(x, z, jezdna) {             // najbliższa droga w okolicy ok. 12 m
  let n = null;
  for (const [e, i] of drogiKom.get(klucz(floor(x / 20), floor(z / 20))) || []) {
    if (jezdna && e.t > 5) continue;
    const r = rzut(e, i, x, z); if (!n || r.d - r.e.w < n.d - n.e.w) n = r;
  }
  return n;
}
function drogaDaleko(x, z, maxT = 5) {
  let n = null;
  for (const e of drogi) { if (e.t > maxT || (n && (e.x0 - n.d > x || e.x1 + n.d < x || e.z0 - n.d > z || e.z1 + n.d < z))) continue;
    for (let i = 1; i < e.pk.length; i++) { const r = rzut(e, i, x, z); if (!n || r.d < n.d) n = r; } }
  return n;
}
function odleglosci(r) {                   // Dijkstra od punktu na drodze do wszystkich węzłów
  const D = new Float64Array(wezly.length).fill(1e9), P = [], K = [], wst = (n, d, e, z) => { if (d >= D[n]) return; D[n] = d; P[n] = [e, z];
    let i = K.push([d, n]) - 1; while (i && K[(i - 1) >> 1][0] > K[i][0]) { const j = (i - 1) >> 1; [K[i], K[j]] = [K[j], K[i]]; i = j; } };
  const koszt = e => 1 / (RODZAJE[e.t].v * (e.asf ? 1 : .75));
  wst(r.e.a, r.s * koszt(r.e), r.e, -1); wst(r.e.b, (r.e.dl - r.s) * koszt(r.e), r.e, -1);
  while (K.length) {
    const [d, n] = K[0], o = K.pop();
    if (K.length) { K[0] = o; let i = 0; for (;;) { let j = 2 * i + 1; if (j >= K.length) break; if (j + 1 < K.length && K[j + 1][0] < K[j][0]) j++; if (K[j][0] >= K[i][0]) break; [K[i], K[j]] = [K[j], K[i]]; i = j; } }
    if (d > D[n]) continue;
    for (const [e, m] of wezly[n].kr) wst(m, d + e.dl * koszt(e), e, n);
  }
  return {D, P};
}
function trasa(r, cel, w = odleglosci(r)) {
  if (w.D[cel] > 1e8) return null;
  const kaw = []; let n = cel, p;
  while ((p = w.P[n])[1] >= 0) { kaw.push(p[0].b === n ? p[0].pk : [...p[0].pk].reverse()); n = p[1]; }
  const pk = r.e.b === n ? r.e.pk.filter(q => q.s > r.s) : r.e.pk.filter(q => q.s < r.s).reverse();
  kaw.push([{x: r.x, z: r.z}, ...pk]); const l = kaw.reverse().flat();
  let dl = 0; for (let i = 1; i < l.length; i++) dl += hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z);
  return {pk: l, dl, czas: w.D[cel]};
}

/* ---------- kawałki świata ---------- */
const KOLOR = {r: '#8fae5c', g: '#86b25a', m: '#94b562', f: '#c9b45e', o: '#8fb25c', y: '#a8a077', c: '#8aa46a', w: '#7d9a5e', s: '#83a457', k: '#a9a79f', p: '#6faa52', l: '#5d7d41', W: '#5f9dba'};
const ZBOZA = ['#dcc062', '#cfae52', '#a9b957', '#8fae4d', '#b99a63', '#e2cc78', '#7fa348', '#c4a45a'];
const obszK = new Map(), budK = new Map(), drzK = new Map(), wezK = new Map(), tabK = new Map(), ciekK = new Map(), kawalki = new Map();
const wspolne = new Map();
function doKawalkow(m, q, v) {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (let i = 0; i < q.length; i += 2) { a = min(a, q[i]); b = max(b, q[i]); c = min(c, q[i + 1]); d = max(d, q[i + 1]); }
  const f = t => clamp(floor((t / 10 - X0) / KAWALEK), 0, KN - 1);
  for (let i = f(a - 80); i <= f(b + 80); i++) for (let j = f(c - 80); j <= f(d + 80); j++) doMapy(m, klucz(i, j), v);
  return [a / 10, b / 10, c / 10, d / 10];
}
function przygotujMape() {
  M.obszary.forEach((o, nr) => { const v = {k: o[0], q: o[1], nr}; v.gr = doKawalkow(obszK, o[1][0], v);
    let n = 0, q = o[1][0]; for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length, dx = q[j] - q[i], dz = q[j + 1] - q[i + 1], d = hypot(dx, dz); if (d > n) { n = d; v.kat = atan2(dz, dx); } } });
  M.cieki.forEach(c => doKawalkow(ciekK, c[1], c));
  M.budynki = M.budynki.filter(([r, , nazwa, [x, z, L, w]]) => { if (nazwa || L * w > 65) return true; const d = droga(x, z, true); return !d || d.d > d.e.w + w / 2; });   // drobne obiekty nachodzące na jezdnię
  M.budynki.forEach((b, i) => { b.nr = i; doMapy(budK, nrK(b[3][0], b[3][1]), b); });
  M.drzewa.forEach(d => doMapy(drzK, nrK(d[0], d[1]), d));
  wezly.forEach(w => { if (w.w) doMapy(wezK, nrK(w.x, w.z), w); });
  M.tablice.forEach(t => doMapy(tabK, nrK(t[1], t[2]), t));
}
const sciezka = (x, q) => { x.beginPath(); for (const r of q) { x.moveTo(r[0] / 10, r[1] / 10); for (let i = 2; i < r.length; i += 2) x.lineTo(r[i] / 10, r[i + 1] / 10); x.closePath(); } };
const szum = rysunek(128, 128, x => { for (let i = 0; i < 900; i++) { x.fillStyle = los(i) > .5 ? '#ffffff14' : '#00000012'; x.fillRect(los(i + .3) * 128, los(i + .7) * 128, 2 + los(i) * 5, 2); } });

function podloze(k, ox, oz) {
  const N = 512, S = N / KAWALEK;
  return rysunek(N, N, x => {
    x.fillStyle = '#97b564'; x.fillRect(0, 0, N, N);
    x.setTransform(S, 0, 0, S, -ox * S, -oz * S);
    for (const o of obszK.get(k) || []) {
      sciezka(x, o.q); x.fillStyle = KOLOR[o.k]; x.fill('evenodd');
      if (o.k === 'f' || o.k === 'm') {            // zagony wzdłuż najdłuższej miedzy
        x.save(); x.clip('evenodd');
        const [a, b, c, d] = o.gr, mx = (a + b) / 2, mz = (c + d) / 2, R = hypot(b - a, d - c) / 2;
        x.translate(mx, mz); x.rotate(o.kat);
        let y = -R, i = 0;
        while (y < R) {
          const s = 28 + los(o.nr * 7 + i) * 60, kol = o.k === 'm' ? '#9cbb66' : ZBOZA[floor(los(o.nr * 3.7 + i * 1.3) * ZBOZA.length)];
          x.globalAlpha = o.k === 'm' ? .4 : 1; x.fillStyle = kol; x.fillRect(-R, y, 2 * R, s); x.globalAlpha = 1;
          if (o.k === 'f') { x.fillStyle = '#00000010'; for (let t = y; t < y + s; t += 5) x.fillRect(-R, t, 2 * R, 1.8); }
          y += s; i++;
        }
        x.restore();
      }
    }
    x.lineCap = x.lineJoin = 'round';
    for (const c of ciekK.get(k) || []) { x.beginPath(); for (let i = 0; i < c[1].length; i += 2) x.lineTo(c[1][i] / 10, c[1][i + 1] / 10);
      x.strokeStyle = '#7b9a50'; x.lineWidth = c[0] / 10 + 4; x.stroke(); x.strokeStyle = KOLOR.W; x.lineWidth = c[0] / 10 + 1; x.stroke(); }
    for (const b of budK.get(k) || []) { const [bx, bz, L, w, a] = b[3]; x.save(); x.translate(bx, bz); x.rotate(a); x.fillStyle = '#7f7a5c66'; x.fillRect(-L / 2 - 2.5, -w / 2 - 2.5, L + 5, w + 5); x.restore(); }
    x.strokeStyle = '#a59a6c'; for (const [e, i] of odcinki.get(k) || []) { x.lineWidth = e.w * 2 + 2.6; x.beginPath(); x.moveTo(e.pk[i - 1].x, e.pk[i - 1].z); x.lineTo(e.pk[i].x, e.pk[i].z); x.stroke(); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(szum, 'repeat'); x.fillRect(0, 0, N, N);
  });
}
function maskaDrzew(k, ox, oz) {           // 1 = las, 2 = sad; drogi i zabudowa wycięte
  const N = 64, S = N / KAWALEK;
  const d = rysunek(N, N, x => {
    x.setTransform(S, 0, 0, S, -ox * S, -oz * S);
    for (const o of obszK.get(k) || []) if ('lo'.includes(o.k)) { sciezka(x, o.q); x.fillStyle = o.k === 'l' ? '#f00' : '#0f0'; x.fill('evenodd'); }
    x.globalCompositeOperation = 'destination-out';
    for (const o of obszK.get(k) || []) if ('Wp'.includes(o.k)) { sciezka(x, o.q); x.fill(); }
    x.lineCap = 'round'; for (const [e, i] of odcinki.get(k) || []) { x.lineWidth = e.w * 2 + 7; x.beginPath(); x.moveTo(e.pk[i - 1].x, e.pk[i - 1].z); x.lineTo(e.pk[i].x, e.pk[i].z); x.stroke(); }
    for (const b of budK.get(k) || []) { x.beginPath(); x.arc(b[3][0], b[3][1], b[3][2] / 2 + 5, 0, 7); x.fill(); }
  }).getContext('2d').getImageData(0, 0, N, N).data;
  return (i, j) => i < 0 || j < 0 || i >= N || j >= N ? 1 : d[(j * N + i) * 4 + 3] < 128 ? 0 : d[(j * N + i) * 4] > 128 ? 1 : 2;
}

const TYNKI = ['#f3ead2', '#f0d9a2', '#e9e4da', '#d9b98a', '#e8c9a8', '#cfd8c4', '#b98d62', '#f5f1e6', '#e6d3b8'];
const DACHY = ['#a8452f', '#8c3a2c', '#5b4a42', '#4a4f55', '#b5563a', '#7a3b30', '#8d9296'];
const STODOLY = ['#8d6a49', '#a3603f', '#9c9384', '#7b6148', '#b0a690', '#96583e'];
function budynek(S, kaw, b) {
  const [r, pietra, nazwa, [x, z, L0, w0, a], obrys] = b, l = los(b.nr), l2 = los(b.nr + .37);
  const ca = cos(a), sa = sin(a), pol = (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca];
  const L = L0 / 2, w = w0 / 2, dom = r === 'h', okna = dom || r === 's';
  let naroza = obrys ? [] : [pol(-L, -w), pol(L, -w), pol(L, w), pol(-L, w)];
  if (obrys) for (let i = 0; i < obrys.length; i += 2) naroza.push([obrys[i] / 10, obrys[i + 1] / 10]);
  const y0 = min(...naroza.map(p => wys(p[0], p[1]))) - .3, yg = wys(x, z);
  const kond = pietra ? min(pietra, 4) : dom ? (l > .72 && L0 * w0 > 70 ? 2 : 1) : r === 's' ? (L0 > 60 ? 2 : 1) : 1;
  const hs = okna ? kond * 2.9 + .3 : r === 'g' ? 2.5 : r === 'i' ? 6.5 : 3 + min(2.2, w0 * .14);
  const mur = barwa(nazwa === 'Dino' ? '#f2efe8' : dom ? TYNKI[floor(l2 * 9)] : r === 's' ? '#efe3c6' : r === 'i' ? '#b9c2c6' : STODOLY[floor(l2 * 6)]);
  const dach = barwa(nazwa === 'Dino' ? '#c8322a' : dom || r === 's' ? DACHY[floor(l * 7)] : r === 'i' ? '#7d888e' : ['#8d9296', '#7d7f7e', '#8a4a38', '#6e655b'][floor(l * 4)]);
  for (let i = 0; i < naroza.length; i++) { const p = naroza[i], q = naroza[(i + 1) % naroza.length]; sciana(kaw, p[0], p[1], q[0], q[1]); }
  if (r === 'K' || r === 'C') return swiatynia(S, pol, y0, yg, L0, w0, r === 'C', nazwa.startsWith('Kaplica'));
  const yd = yg + hs;
  for (let i = 0; i < naroza.length; i++) {
    const p = naroza[i], q = naroza[(i + 1) % naroza.length], d = hypot(p[0] - q[0], p[1] - q[1]);
    if (okna && d > 3) { S.cz([p[0], yg + .3, p[1]], [q[0], yg + .3, q[1]], [q[0], yd, q[1]], [p[0], yd, p[1]], mur, round(d / 3), kond);
      S.cz([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], yg + .3, q[1]], [p[0], yg + .3, p[1]], barwa('#8f8a80')); }
    else S.cz([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], yd, q[1]], [p[0], yd, p[1]], mur);
  }
  if (obrys) {                             // nieregularny obrys: dach płaski
    const tr = T.ShapeUtils.triangulateShape(naroza.map(p => new T.Vector2(p[0], p[1])), []);
    for (const t of tr) { const [p, q, s] = t.map(i => [naroza[i][0], yd, naroza[i][1]]); S.tr(p, s, q, dach); }
  } else dwuspad(S, pol, L, w, yd, w0 * (r === 'i' || r === 's' ? .16 : .38), dach, mur);
  if (dom) { const [cx, cz] = pol(L * .4, w * .25); slup(S, cx, cz, yd, yd + w0 * .38 + .7, .35, barwa('#9a5a45')); }
}
function dwuspad(S, pol, L, w, y, h, dach, mur) {
  const o = .45, P = (u, v, t) => { const p = pol(u, v); return [p[0], t, p[1]]; }, sp = y - o * h / w;
  S.cz(P(-L - o, w + o, sp), P(L + o, w + o, sp), P(L + o, 0, y + h), P(-L - o, 0, y + h), dach);
  S.cz(P(L + o, -w - o, sp), P(-L - o, -w - o, sp), P(-L - o, 0, y + h), P(L + o, 0, y + h), dach);
  S.tr(P(L, w, y), P(L, -w, y), P(L, 0, y + h), mur); S.tr(P(-L, -w, y), P(-L, w, y), P(-L, 0, y + h), mur);
}
function slup(S, x, z, a, b, r, k, n = 4, r2 = r) {      // graniastosłup lub stożek
  for (let i = 0; i < n; i++) {
    const p = (i + .5) / n * 2 * PI, q = (i + 1.5) / n * 2 * PI, s = n === 4 ? 1.414 : 1;
    const f = (t, R, y) => [x + cos(t) * R * s, y, z + sin(t) * R * s];
    S.cz(f(q, r, a), f(p, r, a), f(p, r2, b), f(q, r2, b), k);
    if (r2 > .1) S.tr(f(q, r2, b), f(p, r2, b), [x, b, z], k);
  }
}
function kopula(S, x, z, y, r, k, zloto) {               // cebulasta kopuła z krzyżem
  const pr = [[.75, 0], [1.05, .45], [1.08, .8], [.8, 1.35], [.35, 1.85], [.1, 2.4]];
  for (let i = 1; i < pr.length; i++) slup(S, x, z, y + pr[i - 1][1] * r, y + pr[i][1] * r, pr[i - 1][0] * r, k, 10, pr[i][0] * r);
  krzyz(S, x, z, y + 2.4 * r, zloto, true);
}
function krzyz(S, x, z, y, k, wsch) {
  slup(S, x, z, y, y + 2, .08, k); const b = (h, s) => S.cz([x - s, y + h, z], [x + s, y + h, z], [x + s, y + h + .18, z], [x - s, y + h + .18, z], k);
  b(1.35, .6); if (wsch) { b(1.7, .3); S.cz([x - .4, y + .85, z], [x + .4, y + .6, z], [x + .4, y + .78, z], [x - .4, y + 1.03, z], k); }
}
function swiatynia(S, pol, y0, yg, L0, w0, cerkiew, mala) {
  const s = mala ? .55 : 1, L = L0 / 2, w = min(w0, 15) / 2, h = 8.5 * s, P = (u, v, t) => { const p = pol(u, v); return [p[0], t, p[1]]; };
  const mur = barwa(cerkiew ? '#f4f1e8' : '#efe6d2'), dach = barwa(cerkiew ? '#3f7d62' : '#9c4230'), zl = barwa('#e8bd3c'), ok = barwa('#46586b');
  const n = [[-L, -w], [L, -w], [L, w], [-L, w]];
  for (let i = 0; i < 4; i++) { const a = n[i], b = n[(i + 1) % 4]; S.cz(P(...a, y0), P(...b, y0), P(...b, yg + h), P(...a, yg + h), mur); }
  for (const v of [-w - .05, w + .05]) for (let u = -L + 3; u < L - 1.5; u += 4) S.cz(P(u - .6, v, yg + h * .3), P(u + .6, v, yg + h * .3), P(u + .6, v, yg + h * .8), P(u - .6, v, yg + h * .8), ok);
  dwuspad(S, pol, L, w, yg + h, w * (cerkiew ? .5 : .9), dach, mur);
  const [tx, tz] = pol(-L + 1, 0), R = 2.9 * s, H = (cerkiew ? 15 : 22) * s;
  slup(S, tx, tz, y0, yg + H, R, mur); slup(S, tx, tz, yg + H, yg + H + .5, R + .3, dach);
  if (cerkiew) {
    kopula(S, tx, tz, yg + H + .5, 2.1 * s, dach, zl);
    const [cx, cz] = pol(L * .3, 0); slup(S, cx, cz, yg + h, yg + h + 6, 3.2, mur, 10); kopula(S, cx, cz, yg + h + 6, 3.3, dach, zl);
  } else { slup(S, tx, tz, yg + H + .5, yg + H + 9.5 * s, R, dach, 4, .05); krzyz(S, tx, tz, yg + H + 9.3 * s, zl); }
}
function sciana(kaw, a, b, c, d) {
  const n = Math.ceil(hypot(c - a, d - b) / 5) || 1, byly = new Set();
  for (let i = 0; i <= n; i++) { const k = klucz(floor((a + (c - a) * i / n) / KOM), floor((b + (d - b) * i / n) / KOM)); if (!byly.has(k)) { byly.add(k); doMapy(kaw.kol, k, [a, b, c, d]); } }
}
const SKROTY = n => n.replace('Ochotnicza Straż Pożarna', 'OSP').replace(/ w (Grodzisku|Siemionach)$/, '').replace(/ w Brańsku.*/, '').replace(/ (pw\.|Opieki).*/, '');
function napis(t, tlo = '#ffffffee', kol = '#10261b', ramka) {
  const f = '700 44px Overpass,"Segoe UI",Roboto,sans-serif', p = rysunek(1, 1, () => {}).getContext('2d'); p.font = f;
  const w = Math.ceil(p.measureText(t).width) + 48;
  const c = rysunek(w, 76, x => { x.fillStyle = tlo; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, 76, 12) : x.rect(0, 0, w, 76); x.fill();
    if (ramka) { x.strokeStyle = ramka; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, 64); }
    x.font = f; x.fillStyle = kol; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, 41); });
  return {t: tekstura(c), w: w / 76};
}
function zbudujKawalek(ci, cj) {
  const k = klucz(ci, cj), ox = X0 + ci * KAWALEK, oz = Z0 + cj * KAWALEK, gr = new T.Group(), kaw = {ci, cj, gr, kol: new Map()};
  const poz = (S, x, z, d) => [x, wys(x, z) + d, z];
  // teren
  const n = KAWALEK / CELL, p = [], u = [], ix = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { p.push(ox + i * CELL, wys(ox + i * CELL, oz + j * CELL), oz + j * CELL); u.push(i / n, 1 - j / n); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1; ix.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
  const nn = []; for (let i = 0; i < p.length; i += 3) { const x = p[i], z = p[i + 2], v = new T.Vector3(wys(x - 40, z) - wys(x + 40, z), 80, wys(x, z - 40) - wys(x, z + 40)).normalize(); nn.push(v.x, v.y, v.z); }
  g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g.setIndex(ix);
  gr.add(new T.Mesh(g, new T.MeshLambertMaterial({map: tekstura(podloze(k, ox, oz))})));
  // drogi i oznakowanie
  const D = new Siatka(), B = new Siatka(), bial = barwa('#fff');
  const nawKol = (asf, t) => barwa(t === 6 ? '#b3aca0' : asf ? (t < 2 ? '#5f6266' : '#74757a') : t === 5 ? '#b39a6b' : '#c3b081');
  const wst = (S, a, b, l, r, d, kol) => S.cz(poz(S, b.x + b.nx * l, b.z + b.nz * l, d), poz(S, a.x + a.nx * l, a.z + a.nz * l, d), poz(S, a.x + a.nx * r, a.z + a.nz * r, d), poz(S, b.x + b.nx * r, b.z + b.nz * r, d), kol);
  for (const [e, i] of odcinki.get(k) || []) {
    const a = e.pk[i - 1], b = e.pk[i], d = e.t === 6 ? .03 : e.asf ? .08 - e.t * .004 : .05, K = nawKol(e.asf, e.t);
    wst(D, a, b, -e.w, 0, d, K); wst(D, a, b, 0, e.w, d, K);
    if (e.t < 2 && e.asf) {
      const skrz = (n, s) => wezly[n].kr.length > 2 && s < 9, blisko = skrz(e.a, a.s) || skrz(e.b, e.dl - b.s);
      if (!blisko) { if (e.t === 0) { wst(B, a, b, -e.w + .2, -e.w + .34, d + .025, bial); wst(B, a, b, e.w - .34, e.w - .2, d + .025, bial); }
        if (i % 2) { const s = {x: a.x + (b.x - a.x) * .6, z: a.z + (b.z - a.z) * .6, nx: b.nx, nz: b.nz}; wst(B, a, s, -.07, .07, d + .025, bial); } }
    }
  }
  for (const w of wezK.get(k) || []) { const r = w.w, K = nawKol(w.a, w.t), d = w.a ? .075 : .045;
    for (let i = 0; i < 12; i++) { const f = t => poz(D, w.x + cos(t) * r, w.z + sin(t) * r, d); D.tr(poz(D, w.x, w.z, d), f((i + 1) / 6 * PI), f(i / 6 * PI), K); } }
  if (D.p.length) gr.add(D.siatka(matDrogi)); if (B.p.length) gr.add(B.siatka(matPasy));
  // budynki
  const S = new Siatka(), ogrod = [];
  for (const b of budK.get(k) || []) {
    budynek(S, kaw, b); const [x, z, L] = b[3];
    if (b[2]) { const t = napis(SKROTY(b[2])), s = new T.Sprite(new T.SpriteMaterial({map: t.t, transparent: true})); const h = 1.7; s.scale.set(h * t.w, h, 1);
      s.position.set(x, wys(x, z) + (b[0] === 'C' || b[0] === 'K' ? 12.5 : 9.5), z); s.renderOrder = 2; gr.add(s); }
    if (b[0] === 'h') for (let i = 0; i < 2; i++) { const l = los(b.nr * 3 + i); if (l > .35) { const t = l * 40, d = L / 2 + 4 + los(b.nr + i * .1) * 6; ogrod.push([x + cos(t) * d, z + sin(t) * d]); } }
  }
  // tablice miejscowości
  for (const [nz, x, z, dx, dz, t] of tabK.get(k) || []) {
    const o = RODZAJE[t].w / 2 + 1.6, sx = x - dz * o, sz = z + dx * o, y = wys(sx, sz);
    slup(S, sx, sz, y, y + 2.9, .05, barwa('#9aa0a3'));
    let q = wspolne.get(nz); if (!q) wspolne.set(nz, q = napis(nz, '#0b6b3a', '#fff', '#fff'));
    const m = new T.Mesh(new T.PlaneGeometry(.62 * q.w, .62), new T.MeshLambertMaterial({map: q.t})); m.position.set(sx - dx * .09, y + 2.55, sz - dz * .09); m.rotation.y = atan2(-dx, -dz); gr.add(m);
    const t2 = new T.Mesh(m.geometry, matDrogiSzare); t2.position.set(sx - dx * .07, y + 2.55, sz - dz * .07); t2.rotation.y = m.rotation.y + PI; gr.add(t2);
  }
  if (S.p.length) gr.add(S.siatka(matBud));
  // drzewa
  const ms = maskaDrzew(k, ox, oz), kr = KAWALEK / 64, L = [[], [], []];
  const posadz = (r, x, z, s) => { L[r].push([x, z, s]); doMapy(kaw.kol, klucz(floor(x / KOM), floor(z / KOM)), [x, z, .45]); };
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const m = ms(i, j); if (!m) continue;
    const nr = (ci * 64 + i) * 1201 + (cj * 64 + j) * 7, l = los(nr), x = ox + (i + .2 + los(nr + .1) * .6) * kr, z = oz + (j + .2 + los(nr + .2) * .6) * kr;
    if (m === 2) { posadz(1, x, z, .5); continue; }
    let brzeg = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (!ms(i + a, j + b)) brzeg = 1;
    if (!brzeg && (i + j * 2) % 4) continue;
    const las = los(floor(x / 170) * 31 + floor(z / 170) * 17), r = l < .12 ? 2 : l < .2 + las * .7 ? 0 : 1;
    posadz(r, x, z, (brzeg ? 1.05 : 1.55) + los(nr + .5) * .6);
  }
  for (const [x, z] of drzK.get(k) || []) posadz(1, x, z, 1.1 + los(x) * .5);
  for (const [x, z] of ogrod) { const d = droga(x, z); if ((!d || d.d > d.e.w + 2.5) && !(budK.get(k)).some(b => hypot(b[3][0] - x, b[3][1] - z) < b[3][2] / 2 + 2)) posadz(1 + (los(z) > .7), x, z, .5 + los(x + z) * .5); }
  const mt = new T.Matrix4(), qt = new T.Quaternion(), os = new T.Vector3(0, 1, 0), kk = new T.Color();
  L.forEach((l, r) => { if (!l.length) return; const m = new T.InstancedMesh(DRZEWA[r], matDrz, l.length);
    l.forEach(([x, z, s], i) => { qt.setFromAxisAngle(os, x * 7); m.setMatrixAt(i, mt.compose(new T.Vector3(x, wys(x, z) - .15, z), qt, new T.Vector3(s, s * (.9 + los(x + i) * .3), s))); const j = .82 + los(z + i) * .36; m.setColorAt(i, kk.setRGB(j, j, j * .95)); });
    m.computeBoundingSphere(); gr.add(m); });
  scena.add(gr); kawalki.set(k, kaw); return kaw;
}
const matDrogiSzare = new T.MeshLambertMaterial({color: '#8d9396'});
function usunKawalek(k, kaw) {
  scena.remove(kaw.gr);
  kaw.gr.traverse(o => { if (o.isInstancedMesh) { o.dispose(); return; } if (o.isMesh) o.geometry.dispose();
    if (o.isSprite || (o.isMesh && o.material.map && o.material !== matBud && ![...wspolne.values()].some(w => w.t === o.material.map))) { o.material.map.dispose(); o.material.dispose(); } });
  kawalki.delete(k);
}
function doladuj(x, z, ile, zasieg = ZASIEG) {
  const l = [], ci = floor((x - X0) / KAWALEK), cj = floor((z - Z0) / KAWALEK), r = Math.ceil(zasieg / KAWALEK);
  for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
    if (i < 0 || j < 0 || i >= KN || j >= KN || kawalki.has(klucz(i, j))) continue;
    const a = X0 + i * KAWALEK, b = Z0 + j * KAWALEK, d = hypot(max(a - x, 0, x - a - KAWALEK), max(b - z, 0, z - b - KAWALEK)); if (d < zasieg) l.push([d, i, j]);
  }
  l.sort((a, b) => a[0] - b[0]).slice(0, ile).forEach(q => zbudujKawalek(q[1], q[2]));
  for (const [k, w] of kawalki) if (hypot(X0 + (w.ci + .5) * KAWALEK - x, Z0 + (w.cj + .5) * KAWALEK - z) > zasieg + 1100) usunKawalek(k, w);
  return l.length;
}

/* ---------- samochody ---------- */
function zrobAuto(kolor) {
  const g = new T.Group(), S = new Siatka(), k = barwa(kolor), sz = barwa('#2c3a44'), cz = barwa('#22262a'), chr = barwa('#d5d8d8');
  // profil boczny małego auta: [przód-tył, wysokość]; przód w stronę -z
  const pr = [[-1.52, .32], [-1.55, .66], [-1.45, .8], [-.72, .9], [-.22, 1.36], [.72, 1.38], [1.32, .92], [1.52, .82], [1.54, .32]], W = .69;
  const szer = y => y > 1 ? W - (y - .9) * .32 : W;
  for (let i = 0; i < pr.length; i++) { const a = pr[i], b = pr[(i + 1) % pr.length], A = szer(a[1]), B = szer(b[1]);
    S.cz([A, a[1], a[0]], [-A, a[1], a[0]], [-B, b[1], b[0]], [B, b[1], b[0]], i === 8 ? cz : k); }
  const szyba = (a, b, m) => { const f = (q, t) => [q[0] + (0), q[1]], A = szer(a[1]) - m, B = szer(b[1]) - m, o = a[0] < 0 ? -.012 : .012;
    S.cz([A, a[1] + .012, a[0] + o], [-A, a[1] + .012, a[0] + o], [-B, b[1] + .012, b[0] + o], [B, b[1] + .012, b[0] + o], sz); };
  szyba([-.68, .937], [-.27, 1.314], .07); szyba([.79, 1.327], [1.24, .981], .08);
  for (const s of [-1, 1]) {
    const f = (z, y, d = 0) => [s * (szer(y) + d), y, z];
    for (let i = 1; i < 8; i++) S.tr([s * W, .6, 0], f(...pr[i - 1]), f(...pr[i]), k); S.tr([s * W, .6, 0], f(...pr[7]), f(...pr[8]), k); S.tr([s * W, .6, 0], f(...pr[8]), f(...pr[0]), k);
    S.cz(f(-.55, .93, .015), f(.2, .93, .015), f(.2, 1.29, .015), f(-.18, 1.29, .015), sz); S.cz(f(.28, .93, .015), f(1.1, .93, .015), f(.68, 1.29, .015), f(.28, 1.29, .015), sz);
    const lam = (z, y, w, kol) => S.cz([s * .52 - w, y - .09, z], [s * .52 + w, y - .09, z], [s * .52 + w, y + .09, z], [s * .52 - w, y + .09, z], barwa(kol));
    lam(-1.56, .62, .12, '#fff6cf'); lam(1.55, .64, .1, '#d3342b');
  }
  for (const z of [-1.56, 1.56]) S.cz([-.68, .36, z], [.68, .36, z], [.68, .48, z], [-.68, .48, z], chr);
  for (const [z, t] of [[-1.565, '#fff'], [1.565, '#fff']]) S.cz([-.24, .37, z], [.24, .37, z], [.24, .47, z], [-.24, .47, z], barwa(t));
  g.add(S.siatka(matAuta));
  g.kola = []; for (const [x, z] of [[-.6, -.95], [.6, -.95], [-.6, .93], [.6, .93]]) { const o = new T.Group(); o.position.set(x, .27, z); const m = new T.Mesh(KOLO, matDrz); o.add(m); o.m = m; g.add(o); g.kola.push(o); }
  const c = new T.Mesh(CIEN, matCien); c.position.y = .035; c.renderOrder = 1; g.add(c); return g;
}
const matAuta = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide});
const KOLO = zlacz([bryla(new T.CylinderGeometry(.27, .27, .16, 14).rotateZ(PI / 2), '#1d1f21'), bryla(new T.CylinderGeometry(.15, .15, .175, 8).rotateZ(PI / 2), '#c9cccc')]);
const CIEN = new T.PlaneGeometry(2.1, 3.9).rotateX(-PI / 2);
const matCien = new T.MeshBasicMaterial({transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, map: tekstura(rysunek(64, 64, x => { const q = x.createRadialGradient(32, 32, 12, 32, 32, 32); q.addColorStop(0, '#000000a0'); q.addColorStop(1, '#00000000'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); }))});
const auto = {x: 0, z: 0, yaw: 0, vx: 0, vz: 0, v: 0, skret: 0, m: zrobAuto('#e8622c')}; scena.add(auto.m);
const osY = new T.Vector3(0, 1, 0), qa = new T.Quaternion(), qb = new T.Quaternion(), nv = new T.Vector3();
function ustaw(o, x, z, yaw) {
  const e = 1.2; nv.set(wys(x - e, z) - wys(x + e, z), 2 * e, wys(x, z - e) - wys(x, z + e)).normalize();
  o.position.set(x, wys(x, z) + .07, z); qa.setFromUnitVectors(osY, nv); qb.setFromAxisAngle(osY, yaw); o.quaternion.copy(qa).multiply(qb);
}
const inne = [];
function ruch(dt) {                        // inne auta jeżdżą po grafie dróg, prawą stroną
  while (inne.length < 9) { const m = zrobAuto(['#3b6fb0', '#f0ede4', '#9da5a8', '#7d2b2b', '#d9c23f', '#3c5a45', '#c9ccd0', '#2f3338', '#5d87a1'][inne.length]); m.visible = false; m.scale.setScalar(1.12); scena.add(m); inne.push({m, e: null, v: 0}); }
  for (const a of inne) {
    if (!a.e || hypot(a.x - auto.x, a.z - auto.z) > 1100) {
      const e = drogi[floor(Math.random() * drogi.length)], p = e.pk[floor(e.pk.length / 2)], d = hypot(p.x - auto.x, p.z - auto.z);
      a.m.visible = false; if (e.t > 3 || !e.asf || d < 180 || d > 950) { a.e = null; continue; }
      a.e = e; a.s = p.s; a.k = Math.random() < .5 ? 1 : -1; a.m.visible = true; a.v = 8;
    }
    const e = a.e; let i = 1; while (i < e.pk.length - 1 && e.pk[i].s < a.s) i++;
    const p = e.pk[i - 1], q = e.pk[i], t = clamp((a.s - p.s) / (q.s - p.s), 0, 1), o = a.k * e.w * .5;
    const cx = p.x + (q.x - p.x) * t + (p.nx + (q.nx - p.nx) * t) * o, cz = p.z + (q.z - p.z) * t + (p.nz + (q.nz - p.nz) * t) * o;
    if (a.x === undefined || hypot(cx - a.x, cz - a.z) > 12) { a.x = cx; a.z = cz; a.yaw = atan2(-(q.x - p.x) * a.k, -(q.z - p.z) * a.k); }
    const g = 1 - exp(-7 * dt), ox = a.x, oz = a.z; a.x += (cx - a.x) * g; a.z += (cz - a.z) * g;
    if (hypot(a.x - ox, a.z - oz) > .01) { const y = atan2(-(a.x - ox), -(a.z - oz)); a.yaw += atan2(sin(y - a.yaw), cos(y - a.yaw)) * min(1, 9 * dt); }
    ustaw(a.m, a.x, a.z, a.yaw);
    let cel = e.t < 2 ? 17 : 10;
    for (const b of [auto, ...inne]) { if (b === a || b.x === undefined || (b !== auto && !b.e)) continue; const dx = b.x - a.x, dz = b.z - a.z, pd = -dx * sin(a.yaw) - dz * cos(a.yaw), bk = abs(dx * cos(a.yaw) - dz * sin(a.yaw)); if (pd > 0 && pd < 6 + a.v * 1.3 && bk < 1.7) cel = 0; }
    a.stoi = cel ? 0 : (a.stoi || 0) + dt; if (a.stoi > 3) { a.k = -a.k; a.stoi = 0; cel = 6; a.v = 2; }     // zablokowane auto zawraca
    a.v += clamp(cel - a.v, -9 * dt, 3 * dt); a.s += a.v * a.k * dt; a.m.kola.forEach(o => o.m.rotation.x -= a.v * dt / .27);
    if (a.s > e.dl || a.s < 0) {
      const n = a.s < 0 ? e.a : e.b, w = wezly[n].kr.filter(([f]) => f !== e && f.asf && f.t < 4), l = w.length ? w : null;
      if (!l) { a.k = -a.k; a.s = clamp(a.s, 0, e.dl); continue; }
      const f = l[floor(Math.random() * l.length)][0]; a.e = f; if (f.a === n) { a.k = 1; a.s = 0; } else { a.k = -1; a.s = f.dl; }
    }
  }
}

/* ---------- sterowanie ---------- */
const kl = {}, ster = {kier: 0, dotyk: false, gaz: 0, ham: 0};
const KLAW = {ArrowUp: 'g', KeyW: 'g', ArrowDown: 'h', KeyS: 'h', Space: 'h', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'p', KeyD: 'p'};
addEventListener('keydown', e => { if (!gra.trwa) return; const k = KLAW[e.code]; if (k) { kl[k] = 1; e.preventDefault(); } else if (e.repeat) return; else if (e.code === 'KeyC') widok(); else if (e.code === 'KeyR') naDroge(); else if (e.code === 'KeyM') duzaMapa(true); else if (e.code === 'Escape') doMenu(); });
addEventListener('keyup', e => { const k = KLAW[e.code]; if (k) kl[k] = 0; });
const pusc = () => { for (const k in kl) kl[k] = 0; ster.gaz = ster.ham = ster.kier = 0; ster.dotyk = false; $('gaz').classList.remove('wcisniety'); $('hamulec').classList.remove('wcisniety'); };
addEventListener('blur', pusc);
addEventListener('contextmenu', e => e.preventDefault());
{
  const k = $('kierownica'); let x0 = 0, id = null;
  k.addEventListener('pointerdown', e => { id = e.pointerId; k.setPointerCapture(id); const r = k.getBoundingClientRect(); x0 = r.left + r.width / 2; ster.dotyk = true; ruszaj(e); });
  const ruszaj = e => { if (e.pointerId === id) { const v = clamp((e.clientX - x0) / 68, -1, 1); ster.kier = sign(v) * abs(v) ** 1.35; } };
  k.addEventListener('pointermove', ruszaj);
  const koniec = e => { if (e.pointerId === id) { id = null; ster.dotyk = false; ster.kier = 0; } };
  k.addEventListener('pointerup', koniec); k.addEventListener('pointercancel', koniec);
  for (const [n, p] of [['gaz', 'gaz'], ['hamulec', 'ham']]) {
    const b = $(n), f = v => () => { ster[p] = v; b.classList.toggle('wcisniety', !!v); };
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); f(1)(); }); b.addEventListener('pointerup', f(0)); b.addEventListener('pointercancel', f(0));
  }
}

/* ---------- fizyka gracza ---------- */
const gra = {trwa: false, tryb: null, cel: null, punkty: 0, kursy: 0, czas: 0, widok: 0, pod: null, tr: null, bylo: []};
function krok(dt) {
  const kier = ster.dotyk ? ster.kier : (kl.p ? 1 : 0) - (kl.l ? 1 : 0), gaz = max(ster.gaz, kl.g || 0), ham = max(ster.ham, kl.h || 0);
  auto.skret += (kier - auto.skret) * (1 - exp(-(ster.dotyk ? 14 : 5.5) * dt));
  const r = droga(auto.x, auto.z), na = r && r.d < r.e.w + .5 ? r.e : null; gra.pod = na;
  const [vmax, prz] = na ? na.asf ? [36, 9] : [23, 6] : [12, 4.6];
  const fx = -sin(auto.yaw), fz = -cos(auto.yaw), px = -fz, pz = fx;    // przód i prawo
  let v = auto.vx * fx + auto.vz * fz, l = auto.vx * px + auto.vz * pz;
  if (gaz) v += (v < 0 ? 9 : 5.2 * max(0, 1 - v / vmax)) * gaz * dt;
  if (ham) v = v > .4 ? max(0, v - 10 * ham * dt) : max(-6, v - 3 * ham * dt);
  if (!gaz && !ham) v -= sign(v) * min(abs(v), (.7 + abs(v) * .035) * dt);
  if (v > vmax) v -= min(v - vmax, 7 * dt);
  v += (wys(auto.x - fx, auto.z - fz) - wys(auto.x + fx, auto.z + fz)) / 2 * 5 * dt * min(1, abs(v));  // lekko z górki
  const kat = auto.skret * .58 / (1 + (v / 13) ** 2), obr = clamp(v * Math.tan(kat) / 1.9, -prz / max(1, abs(v)), prz / max(1, abs(v)));
  l *= exp(-(na && na.asf ? 7 : 3.2) * dt);
  auto.vx = fx * v + px * l; auto.vz = fz * v + pz * l; auto.v = v; auto.yaw -= obr * dt;
  auto.x += auto.vx * dt; auto.z += auto.vz * dt;
  const g = 45, X1 = X0 + (NX - 1) * CELL, Z1 = Z0 + (NZ - 1) * CELL, nx = clamp(auto.x, X0 + g, X1 - g), nz = clamp(auto.z, Z0 + g, Z1 - g);
  if (nx !== auto.x || nz !== auto.z) { auto.x = nx; auto.z = nz; auto.vx *= .5; auto.vz *= .5; powiedz('Tu kończy się mapa, zawróć'); }
  kolizje();
}
function odbij(nx, nz, ile, mocno) {
  auto.x += nx * ile; auto.z += nz * ile; const p = auto.vx * nx + auto.vz * nz;
  if (p < 0) { auto.vx -= nx * p * 1.25; auto.vz -= nz * p * 1.25; if (p < -2) { auto.vx *= .75; auto.vz *= .75; stuk(min(1, -p / 12)); } }
}
function kolizje() {
  const ci = floor(auto.x / KOM), cj = floor(auto.z / KOM), fx = -sin(auto.yaw), fz = -cos(auto.yaw), R = .78;
  const ki = floor((auto.x - X0) / KAWALEK), kj = floor((auto.z - Z0) / KAWALEK);
  for (let a = ki - 1; a <= ki + 1; a++) for (let b = kj - 1; b <= kj + 1; b++) {
    const kaw = kawalki.get(klucz(a, b)); if (!kaw) continue;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const o of kaw.kol.get(klucz(i, j)) || [])
      for (const s of [-.8, .8]) {
        const x = auto.x + fx * s, z = auto.z + fz * s; let px = o[0], pz = o[1], r = R;
        if (o.length === 4) { const dx = o[2] - o[0], dz = o[3] - o[1], t = clamp(((x - o[0]) * dx + (z - o[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); px += dx * t; pz += dz * t; } else r += o[2];
        const d = hypot(x - px, z - pz); if (d < r && d > 1e-4) odbij((x - px) / d, (z - pz) / d, r - d);
      }
  }
  for (const a of inne) if (a.e) { const d = hypot(auto.x - a.x, auto.z - a.z); if (d < 2 && d > .01) { a.v *= .3; odbij((auto.x - a.x) / d, (auto.z - a.z) / d, 2 - d); } }
}
function postaw(r, kier = 1) {             // na prawym pasie, zgodnie z kierunkiem
  const a = r.e.pk[r.i - 1], b = r.e.pk[r.i], o = r.e.w * .45 * kier; auto.x = r.x + b.nx * o; auto.z = r.z + b.nz * o;
  auto.yaw = atan2(-(b.x - a.x) * kier, -(b.z - a.z) * kier); auto.vx = auto.vz = auto.v = auto.skret = 0; kamK = auto.yaw;
}
function naDroge() { const r = drogaDaleko(auto.x, auto.z, 4); const a = r.e.pk[r.i - 1], b = r.e.pk[r.i]; postaw(r, -(b.x - a.x) * sin(auto.yaw) - (b.z - a.z) * cos(auto.yaw) >= 0 ? 1 : -1); }

/* ---------- kursy na czas ---------- */
const wsie = [];
const slupCelu = new T.Mesh(new T.CylinderGeometry(7, 7, 60, 24, 1, true), new T.MeshBasicMaterial({color: '#ffd21f', transparent: true, opacity: .38, side: T.DoubleSide, depthWrite: false})); slupCelu.visible = false; scena.add(slupCelu);
const tutaj = () => drogaDaleko(auto.x, auto.z);
function nowyCel() {
  const r = tutaj(), w = odleglosci(r);
  let l = wsie.map(q => ({q, t: trasa(r, q.n, w)})).filter(o => o.t && o.t.dl > 1300);
  const s = l.filter(o => o.t.dl < 2600 + gra.kursy * 500 && !gra.bylo.includes(o.q.nazwa)); l.sort((a, b) => a.t.dl - b.t.dl);
  const o = s.length ? s[floor(Math.random() * s.length)] : l.find(o => !gra.bylo.includes(o.q.nazwa)) || l[0];
  gra.bylo.push(o.q.nazwa); if (gra.bylo.length > 12) gra.bylo.shift();
  gra.cel = o.q; gra.tr = o.t; gra.czas += round(o.t.czas * max(.95, 1.25 - gra.kursy * .04) + 10);
  const c = wezly[o.q.n]; slupCelu.position.set(c.x, wys(c.x, c.z) + 28, c.z); slupCelu.visible = true;
  $('kurs').hidden = false; $('cel').textContent = o.q.nazwa;
}
function sprawdzCel(dt) {
  gra.czas -= dt; const c = wezly[gra.cel.n];
  if (hypot(c.x - auto.x, c.z - auto.z) < 14) {
    const p = 100 + round(gra.czas) * 2; gra.punkty += p; gra.kursy++; gra.czas = min(gra.czas, 20); const n = gra.cel.nazwa; nowyCel(); powiedz(`${n}: +${p} pkt. Teraz ${gra.cel.nazwa}`); dzyn();
  } else if (gra.czas <= 0) {
    gra.trwa = false; pusc(); let rek = 0; try { rek = +localStorage.getItem('grodzisk-rekord') || 0; if (gra.punkty > rek) localStorage.setItem('grodzisk-rekord', gra.punkty); } catch {}
    $('tekstwyniku').textContent = `Ukończone kursy: ${gra.kursy}. Punkty: ${gra.punkty}. ` + (gra.punkty > rek ? 'To nowy rekord!' : `Rekord: ${rek}.`); $('wynik').hidden = false; $('hud').hidden = true;
  }
}
function start(tryb, poz) {
  Object.assign(gra, {trwa: true, tryb, punkty: 0, kursy: 0, czas: 0, cel: null, tr: null, bylo: []}); slupCelu.visible = false; $('kurs').hidden = true;
  if (poz) postaw(poz);
  if (tryb === 'kursy') { nowyCel(); const q = gra.tr.pk[min(3, gra.tr.pk.length - 1)]; if (-(q.x - auto.x) * sin(auto.yaw) - (q.z - auto.z) * cos(auto.yaw) < 0) postaw(tutaj(), -1); } else powiedz('Szerokiej drogi!');
  $('menu').hidden = $('wynik').hidden = true; $('hud').hidden = false; dzwiekStart();
}
function wznow() { gra.trwa = true; $('menu').hidden = true; $('hud').hidden = false; dzwiekStart(); }
function doMenu() { gra.trwa = false; pusc(); $('menu').hidden = false; $('hud').hidden = true; $('bwznow')?.remove();
  const b = document.createElement('button'); b.id = 'bwznow'; b.className = 'duzy glowny'; b.textContent = 'Wróć do jazdy'; b.onclick = wznow; $('bkursy').before(b); $('bkursy').classList.remove('glowny'); }
let komT; function powiedz(t) { const k = $('komunikat'); k.textContent = t; k.classList.add('jest'); clearTimeout(komT); komT = setTimeout(() => k.classList.remove('jest'), 2600); }

/* ---------- mapy ---------- */
const mk = $('mapka').firstElementChild.getContext('2d');
const linia = (x, l, f = p => p) => { x.beginPath(); for (const p of l) x.lineTo(p.x, p.z); x.stroke(); };
function mapka() {
  const N = 248, R = 420, S = N / 2 / R, x = mk; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#dfe9cf'; x.fillRect(0, 0, N, N);
  x.translate(N / 2, N * .6); x.rotate(auto.yaw); x.scale(S, S); x.translate(-auto.x, -auto.z); x.lineJoin = x.lineCap = 'round';
  const c = nrKi(auto.x), d = nrKi(auto.z); const byly = new Set();
  for (let i = c - 1; i <= c + 1; i++) for (let j = d - 1; j <= d + 1; j++) for (const o of obszK.get(klucz(i, j)) || []) if ('lW'.includes(o.k) && !byly.has(o)) { byly.add(o); sciezka(x, o.q); x.fillStyle = o.k === 'l' ? '#b4cf9a' : '#8fc0d8'; x.fill('evenodd'); }
  const l = drogi.filter(e => e.t < 6 && e.x0 < auto.x + 560 && e.x1 > auto.x - 560 && e.z0 < auto.z + 560 && e.z1 > auto.z - 560).sort((a, b) => b.t - a.t);
  for (const e of l) { x.strokeStyle = e.asf ? '#5d6468' : '#b09a6a'; x.lineWidth = e.t < 2 ? 15 : e.t < 4 ? 11 : 6; linia(x, e.pk); }
  if (gra.tr) { x.strokeStyle = '#e0242b'; x.lineWidth = 12; linia(x, gra.tr.pk); const q = wezly[gra.cel.n]; x.fillStyle = '#e0242b'; x.beginPath(); x.arc(q.x, q.z, 26, 0, 7); x.fill(); }
  x.setTransform(1, 0, 0, 1, N / 2, N * .6); x.fillStyle = '#e8622c'; x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -15); x.lineTo(11, 12); x.lineTo(0, 6); x.lineTo(-11, 12); x.closePath(); x.stroke(); x.fill();
}
const nrKi = v => floor((v - X0) / KAWALEK);
let mapaS = 1;
function duzaMapa(otw) {
  $('duzamapa').hidden = !otw; gra.trwa = !otw; pusc(); if (!otw) return;
  $('opismapy').textContent = gra.tryb === 'kursy' ? `Cel: ${gra.cel.nazwa}` : 'Dotknij nazwy wsi, aby się tam przenieść';
  const c = $('duzamapa').querySelector('canvas'), box = c.parentElement, W = max(900, box.clientWidth, box.clientHeight), d = min(2, devicePixelRatio || 1), R = (NX - 1) * CELL;
  c.width = c.height = W * d; c.style.width = c.style.height = W + 'px'; mapaS = W / R; const x = c.getContext('2d'), S = W * d / R;
  x.fillStyle = '#dfe9cf'; x.fillRect(0, 0, W * d, W * d); x.setTransform(S, 0, 0, S, -X0 * S, -Z0 * S); x.lineJoin = x.lineCap = 'round';
  for (const o of M.obszary) if ('lWr'.includes(o[0])) { sciezka(x, o[1]); x.fillStyle = {l: '#b4cf9a', W: '#8fc0d8', r: '#efe3c4'}[o[0]]; x.fill('evenodd'); }
  for (const e of [...drogi].sort((a, b) => b.t - a.t)) if (e.t < 6) { x.strokeStyle = e.asf ? '#5d6468' : '#b8a57c'; x.lineWidth = e.t < 2 ? 32 : e.t < 4 ? 20 : 9; linia(x, e.pk); }
  if (gra.tr) { x.strokeStyle = '#e0242b'; x.lineWidth = 34; linia(x, gra.tr.pk); }
  x.fillStyle = '#7c8a63'; for (const b of M.budynki) x.fillRect(b[3][0] - 7, b[3][1] - 7, 14, 14);
  x.setTransform(d, 0, 0, d, 0, 0); x.textAlign = 'center'; x.lineWidth = 4;
  for (const w of wsie) { const X = (w.x - X0) * mapaS, Y = (w.z - Z0) * mapaS; x.font = `700 ${w.nazwa === 'Grodzisk' ? 19 : 13}px Overpass,sans-serif`; x.strokeStyle = '#fff'; x.strokeText(w.nazwa, X, Y); x.fillStyle = '#10261b'; x.fillText(w.nazwa, X, Y); }
  const ax = (auto.x - X0) * mapaS, ay = (auto.z - Z0) * mapaS; x.save(); x.translate(ax, ay); x.rotate(-auto.yaw); x.fillStyle = '#e8622c'; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.stroke(); x.fill(); x.restore();
  box.scrollTo(ax - box.clientWidth / 2, ay - box.clientHeight / 2);
}
$('duzamapa').querySelector('canvas').addEventListener('click', e => {
  if (gra.tryb === 'kursy') return; const x = e.offsetX, y = e.offsetY; let n = null, d = 34;
  for (const w of wsie) { const q = hypot((w.x - X0) * mapaS - x, ((w.z - Z0) * mapaS - y) * 1.6); if (q < d) { d = q; n = w; } }
  if (n) { postaw(drogaDaleko(n.x, n.z, 3)); doladuj(auto.x, auto.z, 4); duzaMapa(false); powiedz(n.nazwa); }
});

/* ---------- dźwięk ---------- */
let dz = null, cicho = false;
function dzwiekStart() {
  if (dz) { dz.c.resume(); return; }
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)(), g = c.createGain(), f = c.createBiquadFilter(), m = c.createGain(); m.gain.value = cicho ? 0 : .5; m.connect(c.destination);
    f.type = 'lowpass'; f.frequency.value = 400; f.connect(g); g.gain.value = 0; g.connect(m);
    const o = ['sawtooth', 'square'].map((t, i) => { const q = c.createOscillator(); q.type = t; q.connect(f); q.start(); return q; });
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), sf = c.createBiquadFilter(), sg = c.createGain(); s.buffer = b; s.loop = true; sf.type = 'bandpass'; sf.frequency.value = 500; sg.gain.value = 0; s.connect(sf).connect(sg).connect(m); s.start();
    dz = {c, g, f, m, o, sg, sf, b};
  } catch {}
}
function dzwiek() {
  if (!dz) return; const v = abs(auto.v), t = dz.c.currentTime, b = [0, 6, 12, 20, 40].findIndex(q => v < q), d = [0, 6, 12, 20, 40], n = clamp((v - (d[b - 1] || 0)) / (d[max(1, b)] - (d[b - 1] || 0)), 0, 1);
  const obr = 34 + n * 62 + (b > 1 ? 14 : 0), gaz = max(ster.gaz, kl.g || 0), on = gra.trwa ? 1 : 0;
  dz.o[0].frequency.setTargetAtTime(obr, t, .06); dz.o[1].frequency.setTargetAtTime(obr / 2, t, .06); dz.f.frequency.setTargetAtTime(260 + gaz * 420 + n * 200, t, .08);
  dz.g.gain.setTargetAtTime(on * (.1 + gaz * .1), t, .08); dz.sg.gain.setTargetAtTime(on * min(.22, v * (gra.pod?.asf ? .004 : .014)), t, .1);
}
function ton(f, d, g, k = 0) { if (!dz) return; const o = dz.c.createOscillator(), a = dz.c.createGain(), t = dz.c.currentTime + k; o.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(dz.m); o.start(t); o.stop(t + d); }
let ostStuk = 0; function stuk(s) { if (performance.now() - ostStuk < 200) return; ostStuk = performance.now(); ton(70, .25, .8 * s); }
const dzyn = () => { ton(660, .3, .25); ton(990, .5, .25, .12); };

/* ---------- pętla ---------- */
let kamK = 0, kamY = null, kat0 = 0, ostT = 0, licz = 0, ostHud = 0, ostTr = 0, wolno = 0;
function widok() { gra.widok ^= 1; $('bwidok').setAttribute('aria-pressed', !!gra.widok); }
function kamera(dt) {
  const y = wys(auto.x, auto.z);
  if (!gra.tryb) { kat0 += dt * .05; const d = 105, x = 75 + cos(kat0) * d, z = 0 + sin(kat0) * d; kam.position.set(x, wys(x, z) + 34, z); kam.lookAt(75, wys(75, 0) + 9, 0); return; }
  kamK += atan2(sin(auto.yaw - kamK), cos(auto.yaw - kamK)) * (1 - exp(-(gra.widok ? 30 : 5) * dt)); const s = sin(kamK), c = cos(kamK);
  if (gra.widok) { nv.set(0, 1.62, .35).applyQuaternion(auto.m.quaternion).add(auto.m.position); kam.position.copy(nv); kam.lookAt(nv.x - s * 10, nv.y - .9 + (wys(auto.x - s * 10, auto.z - c * 10) - y), nv.z - c * 10); return; }
  const d = 6.2 + abs(auto.v) * .05, x = auto.x + s * d, z = auto.z + c * d, cy = max(wys(x, z) + 1.6, y + 2.5); kamY = kamY === null || abs(kamY - cy) > 6 ? cy : kamY + (cy - kamY) * (1 - exp(-8 * dt));
  kam.position.set(x, kamY, z); kam.lookAt(auto.x - s * 4, y + 1.1, auto.z - c * 4);
}
const km = d => d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : round(d / 10) * 10 + ' m';
function hud(t) {
  $('predkosc').textContent = round(abs(auto.v) * 3.6);
  const k = $('kierownica'); k.firstElementChild.style.transform = `rotate(${auto.skret * 100}deg)`; k.setAttribute('aria-valuenow', round(auto.skret * 100));
  if (t - ostTr > 700) { ostTr = t; if (gra.cel) gra.tr = trasa(tutaj(), gra.cel.n) || gra.tr;
    let n = null, d = 1e9; for (const w of wsie) { const q = hypot(w.x - auto.x, w.z - auto.z); if (q < d) { d = q; n = w; } }
    const u = gra.pod?.nazwa, dr = gra.pod?.t === 0 ? 'droga 690' : '', w = d < 900 ? n.nazwa : 'okolice: ' + n.nazwa; $('miejsce').textContent = [w, u ? 'ul. ' + u : dr].filter(Boolean).join(', '); }
  if (gra.cel) {
    const s = max(0, Math.ceil(gra.czas)); $('czas').textContent = `${km(gra.tr.dl)}, ${floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('kurs').classList.toggle('malo', s <= 15);
    let p = gra.tr.pk[0], dl = 0; for (let i = 1; i < gra.tr.pk.length && dl < 45; i++) { const q = gra.tr.pk[i]; dl += hypot(q.x - p.x, q.z - p.z); p = q; }
    const a = atan2(p.x - auto.x, -(p.z - auto.z)) + auto.yaw; $('strzalka').style.transform = `rotate(${a}rad)`;
  }
  mapka();
}
function klatka(t) {
  requestAnimationFrame(klatka); const dt = min(.1, (t - ostT) / 1000 || .016); ostT = t; if (!$('duzamapa').hidden || document.hidden) return;
  posun(dt, t); rend.render(scena, kam);
  if (gra.trwa) { wolno = wolno * .97 + dt * .03; if (++licz > 150 && wolno > .034) { licz = 0; wolno = .02; if (gestosc > .9) { gestosc = max(.85, gestosc - .3); rozmiar(); } else if (ZASIEG > 900) { ZASIEG = 900; scena.fog.near = 250; scena.fog.far = 900; } } }
}
function posun(dt, t) {
  if (gra.trwa) {
    const n = Math.ceil(dt * 90); for (let i = 0; i < n; i++) krok(dt / n);
    ruch(dt); if (gra.tryb === 'kursy') sprawdzCel(dt);
    auto.m.kola.forEach((o, i) => { o.m.rotation.x -= auto.v * dt / .27; if (i < 2) o.rotation.y = -auto.skret * .5; });
  }
  ustaw(auto.m, auto.x, auto.z, auto.yaw); kamera(dt); niebo.position.copy(kam.position); slupCelu.rotation.y += dt;
  doladuj(kam.position.x, kam.position.z, 1); dzwiek();
  if (gra.trwa && t - ostHud > 45) { ostHud = t; hud(t); }
}
document.addEventListener('visibilitychange', () => { pusc(); if (dz) document.hidden ? dz.c.suspend() : dz.c.resume(); });

/* ---------- wczytanie ---------- */
async function wczytaj() {
  const o = await fetch('mapa.json'); if (!o.ok) throw Error(o.status);
  const cz = [], r = o.body.getReader(); let n = 0;
  for (;;) { const {done, value} = await r.read(); if (done) break; cz.push(value); n += value.length; $('pasek').firstElementChild.style.width = min(70, n / 7900) * 1 + '%'; }
  M = JSON.parse(await new Blob(cz).text()); ({x0: X0, z0: Z0, nx: NX, nz: NZ, cell: CELL} = M.siatka); KN = (NX - 1) * CELL / KAWALEK;
  przygotujDrogi(); przygotujMape();
  for (const [nazwa, x, z, duza] of M.miejscowosci) { if (!duza) continue; let b = -1, d = 700;
    wezly.forEach((w, i) => { if (w.t > 3 || !w.kr.length) return; const q = hypot(w.x - x, w.z - z); if (q < d) { d = q; b = i; } }); if (b >= 0) wsie.push({nazwa, x, z, n: b}); }
  await document.fonts?.load('700 44px Overpass').catch(() => {});
  START = drogaDaleko(-60, 60, 2); postaw(START);
  for (let i = 0; i < 9; i++) { doladuj(auto.x, auto.z, 1); $('pasek').firstElementChild.style.width = 70 + i * 3.5 + '%'; await new Promise(q => setTimeout(q)); }
  $('pasek').hidden = true; $('bkursy').textContent = 'Kursy na czas'; $('bkursy').disabled = $('bwolna').disabled = false;
  $('podpowiedz').textContent = matchMedia('(hover:hover) and (pointer:fine)').matches ? 'Strzałki lub WSAD: jazda. C: widok, R: powrót na drogę, M: mapa.' : 'Lewy kciuk kręci kierownicą, prawy wciska pedały.';
}
let START;
const pelny = () => { if (matchMedia('(pointer:coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {}); };
$('bkursy').onclick = () => { pelny(); start('kursy', START); };
$('bwolna').onclick = () => { pelny(); start('wolna', gra.tryb ? null : START); };
$('bznow').onclick = () => start('kursy', START); $('bdalej').onclick = () => start('wolna');
$('bpauza').onclick = doMenu; $('bwidok').onclick = widok; $('bcofnij').onclick = naDroge; $('mapka').onclick = () => duzaMapa(true); $('bzamknij').onclick = () => duzaMapa(false);
$('bdzwiek').onclick = () => { cicho = !cicho; $('bdzwiek').setAttribute('aria-pressed', cicho); if (dz) dz.m.gain.value = cicho ? 0 : .5; };
const TEST = location.hash === '#test';
const ruszaj = d => {
  wczytaj().then(() => {
    if (d?.tryb === 'wolna') { start('wolna'); Object.assign(auto, d.auto); kamK = auto.yaw; }
    if (TEST) window.TEST = {auto, gra, kl, posun, start, postaw, drogaDaleko, wsie, wezly, inne, kawalki, doladuj, trasa, tutaj, droga, duzaMapa, rend, scena, kam, obraz: () => rend.render(scena, kam), get M() { return M; }};
    else requestAnimationFrame(klatka);
  }).catch(e => { console.error(e); $('bkursy').textContent = 'Nie udało się wczytać mapy'; $('podpowiedz').textContent = 'Odśwież stronę. Gra musi być otwarta z adresu internetowego, nie z pliku.'; });
};
window.claude?.hot?.snapshot?.(() => ({tryb: gra.tryb, auto: {x: auto.x, z: auto.z, yaw: auto.yaw}}));
window.claude?.hot?.ready ? window.claude.hot.ready(ruszaj) : ruszaj(window.claude?.hot?.data);
}
