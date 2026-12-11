import * as THREE from './three.module.min.js';

// ---------- utils ----------
const $ = id => document.getElementById(id);
const P = new URLSearchParams(location.search);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(20261130);
function hash(i, j) { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf); return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v); }
function fbm(x, z) { let a = .5, s = 0, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); f *= 2; a *= .5; } return s; }
const S = 190; // main city half size
const DIST = [{ x: 0, z: 0, h: 190 }, { x: 720, z: -520, h: 90 }, { x: -620, z: 600, h: 60 }, { x: 120, z: 1500, h: 75, kg: 1 }];
const riverX = z => 38 * Math.sin(z * 0.017) + 20;
function distEq(x, z) { let m = 1e9; for (const d of DIST) m = Math.min(m, Math.max(Math.abs(x - d.x), Math.abs(z - d.z)) - d.h); return m; }
function roadDist(x, z) { let m = 1e9; for (const P2 of [ROAD_A, ROAD_B, ROAD_C]) for (let i = 0; i < P2.length - 1; i++) { const ax = P2[i][0], az = P2[i][1], bx = P2[i + 1][0] - ax, bz = P2[i + 1][1] - az; const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1); m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return m; }
const SEA_Y = -1.5, seaMask = (x, z) => 1 - smooth(520, 700, Math.hypot((x - 120) * .8, z - 1500));
function pdist(P2, x, z) { let m = 1e9; for (let i = 0; i < P2.length - 1; i++) { const ax = P2[i][0], az = P2[i][1], bx = P2[i + 1][0] - ax, bz = P2[i + 1][1] - az; const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1); m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return m; }
function height(x, z) {
  const r = Math.hypot(x, z);
  const hills = fbm(x * .0028, z * .0028) * 60 - 14;
  const mount = smooth(1000, 1750, r) * (110 + fbm(x * .004 + 9, z * .004 + 3) * 360);
  const peaks = smooth(350, 700, r) * Math.pow(Math.max(fbm(x * .0019 + 40, z * .0019 + 7) - .45, 0) * 2.4, 2) * 240;
  const flat = Math.max(1 - smooth(25, 150, distEq(x, z)), .9 * (1 - smooth(25, 170, roadDist(x, z))));
  const volc = Math.min(Math.pow(Math.max(0, 1 - Math.hypot(x + 700, z + 1000) / 760), 1.5) * 820, 690);
  let h = lerp(hills + mount + peaks + volc, 2, flat);
  { const sm = seaMask(x, z); if (sm > 0) { const kd = Math.max(Math.abs(x - 120), Math.abs(z - 1500)) - 75; const keep = Math.max(1 - smooth(40, 130, kd), 1 - smooth(16, 52, pdist(ROAD_C, x, z))); h = lerp(h, lerp(-22, 2, keep), sm); } }
  if (Math.abs(z) < 240 && Math.abs(x) < 260) h -= smooth(16, 5, Math.abs(x - riverX(z))) * 3.2 * (1 - smooth(200, 238, Math.abs(z)));
  return h;
}

const ROAD_A = [[0, S + 8], [180, 330], [380, 150], [560, -150], [650, -430]]; const ROAD_B = [[0, S + 8], [-150, 400], [-420, 520], [-590, 590]];
function roadPt(P2, t) { const n = P2.length - 1, f = Math.min(t, .9999) * n, i = Math.floor(f), u = f - i; return [lerp(P2[i][0], P2[i + 1][0], u), lerp(P2[i][1], P2[i + 1][1], u)]; }
const ROAD_C = [[0, S + 8], [60, 400], [100, 650], [120, 900], [130, 1200], [120, 1440]];
const roadA = t => roadPt(ROAD_A, t), roadB = t => roadPt(ROAD_B, t), roadC = t => roadPt(ROAD_C, t);
const ROAD_A_LEN = (() => { let l = 0; for (let i = 0; i < ROAD_A.length - 1; i++) l += Math.hypot(ROAD_A[i + 1][0] - ROAD_A[i][0], ROAD_A[i + 1][1] - ROAD_A[i][1]); return l; })();
// ---------- renderer / scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
const scene = new THREE.Scene();
const FOG = new THREE.Color(0xb86aa6);
scene.fog = new THREE.FogExp2(FOG, 0.001);
const camera = new THREE.PerspectiveCamera(62, 1, 1, 3200);
const sunDir = new THREE.Vector3(0.22, 0.32, -1).normalize();
let dprCap = Math.min(window.devicePixelRatio || 1, 1.5), scale = P.get('q') ? parseFloat(P.get('q')) : Math.min(dprCap, 1.25);
const QP = { low: { far: 1500, s: .8, cap: 1, sh: 0, army: .4, tree: .4 }, mid: { far: 2400, s: 1, cap: 1.25, sh: 512, army: .6, tree: .7 }, high: { far: 3200, s: 1.25, cap: 1.5, sh: 1024, army: 1, tree: 1 } };
let quality = P.get('ql') || localStorage.getItem('ember-q') || 'mid';
function resize() { renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (partMat) partMat.uniforms.uScale.value = innerHeight * scale * 0.5; if (pmU) pmU.uniforms.uScale.value = innerHeight * scale * .25; }
let pmU = null;
let partMat;

const hemi = new THREE.HemisphereLight(0xb8a0e8, 0xb08c92, 1.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xeee6ff, 2.5); sun.position.copy(sunDir).multiplyScalar(500); scene.add(sun); scene.add(sun.target);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); { const c = sun.shadow.camera; c.left = c.bottom = -150; c.right = c.top = 150; c.near = 10; c.far = 900; } sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
const fill = new THREE.DirectionalLight(0xff9ac0, 0.8); fill.position.set(-.35, .55, 1); scene.add(fill);

// sky dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { uSun: { value: sunDir }, uTime: { value: 0 }, uZen: { value: new THREE.Color(0x5c8fc7) }, uMid: { value: new THREE.Color(0x9ec3d8) }, uHor: { value: new THREE.Color(0xffe6c4) }, uLow: { value: new THREE.Color(0xe8c9a0) }, uCloudA: { value: new THREE.Color(0xcfd9e6) }, uCloudB: { value: new THREE.Color(0xfff3dc) }, uGlow: { value: new THREE.Color(0xffd9a0) }, uPoster: { value: 0 } },
  vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
  fragmentShader: `varying vec3 vD;uniform vec3 uSun,uZen,uMid,uHor,uLow,uCloudA,uCloudB,uGlow;uniform float uTime;uniform float uPoster;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1)),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
  void main(){
   vec3 d=normalize(vD);float y=d.y;
   float sd=max(dot(d,normalize(uSun)),0.);
   vec3 zen=uZen, mid=uMid, hor=uHor;
   vec3 c=mix(hor,mid,smoothstep(0.,.22,y));c=mix(c,zen,smoothstep(.15,.75,y));
   c=mix(uLow,c,smoothstep(-.25,.02,y));
   c+=uGlow*pow(sd,6.)*.28+uGlow*pow(sd,40.)*.4+vec3(1.,.98,.92)*pow(sd,900.)*3.;
   if(y>0.){
     vec2 uv=d.xz/(y+.12)*1.1+vec2(uTime*.004,0.);
     float cl=fbm(uv*1.3);float cov=smoothstep(.5,.78,cl);
     float lit=pow(sd,3.);
     vec3 cc=mix(uCloudA,uCloudB,.3+lit*.7);
     cc+=uGlow*pow(sd,10.)*.4*(1.-cov*.3);
     cov*=smoothstep(.02,.18,y);
     c=mix(c,cc,cov*.88);
   }
   if(uPoster>0.5){
     float drift=sin(uTime*0.05)*0.018;
     vec3 flatc=mix(hor,mid,step(0.16+drift,y));
     flatc=mix(flatc,zen,step(0.50+drift,y));
     flatc=mix(uLow,flatc,step(0.0,y));
     if(y>0.){ vec2 uv2=d.xz/(y+.12)*1.1+vec2(uTime*.004,0.); float cl2=fbm(uv2*1.05); float cov=step(0.58,cl2)*step(0.03,y); flatc=mix(flatc,uCloudB,cov*0.92); }
     float sd2=max(dot(d,normalize(uSun)),0.);
     flatc+=uGlow*step(0.985,sd2)*0.55;
     c=flatc;
   }
   gl_FragColor=vec4(c,1.);}`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

// glow sprite for sun
function glowTex(stops) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(s => gr.addColorStop(s[0], s[1])); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(230,255,248,1)'], [.12, 'rgba(110,240,215,.5)'], [.45, 'rgba(60,160,190,.12)'], [1, 'rgba(60,100,200,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, transparent: true }));
sunSprite.scale.set(430, 430, 1); sunSprite.renderOrder = -9; scene.add(sunSprite);
const flares = [];
for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(160,255,230,.5)'], [.6, 'rgba(120,160,255,.12)'], [1, 'rgba(100,100,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, transparent: true })); s.renderOrder = 50; scene.add(s); flares.push(s); }

// ---------- terrain ----------
{
  const N = 260, W = 4400;
  const g = new THREE.PlaneGeometry(W, W, N, N); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = height(x, z); pos.setY(i, h);
    const d = S + distEq(x, z);
    const n = fbm(x * .03, z * .03);
    const grass = c.setRGB(.24 + n * .1, .27 + n * .1, .12 + n * .03).clone();
    const dirt = new THREE.Color(.55 + n * .1, .36 + n * .06, .24);
    const rock = new THREE.Color(.34 + n * .1, .26 + n * .06, .36 + n * .08);
    const snow = new THREE.Color(.93, .86, .92);
    let k = smooth(80, 200, h); let cc = grass.lerp(rock, k);
    cc.lerp(snow, smooth(380, 470, h));
    cc.lerp(dirt, (1 - smooth(190, 260, d)) * .85 + smooth(.55, .8, n) * .3);
    { const sm = seaMask(x, z); if (sm > 0) { cc.lerp(new THREE.Color(.86, .74, .58), clamp(sm * 3, 0, 1) * smooth(1.7, .4, h)); cc.lerp(new THREE.Color(.14, .26, .4), smooth(-1, -14, h)); } }
    col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  { // terrain split into 6x6 chunks sharing vertex buffers, so off-screen and beyond-far chunks are culled
    const tmat = new THREE.MeshLambertMaterial({ vertexColors: true }), ia = g.index.array, C = 4, bk = Array.from({ length: C * C }, () => []);
    for (let t = 0; t < ia.length; t += 3) { const v = ia[t], cx = clamp(Math.floor((pos.getX(v) + W / 2) / W * C), 0, C - 1), cz = clamp(Math.floor((pos.getZ(v) + W / 2) / W * C), 0, C - 1); bk[cz * C + cx].push(ia[t], ia[t + 1], ia[t + 2]); }
    for (const L of bk) { if (!L.length) continue; const cg = new THREE.BufferGeometry(); cg.setAttribute('position', g.attributes.position); cg.setAttribute('normal', g.attributes.normal); cg.setAttribute('color', g.attributes.color); cg.setIndex(L); cg.computeBoundingSphere(); const tm = new THREE.Mesh(cg, tmat); tm.receiveShadow = true; scene.add(tm); }
  }
}
// roads
for (const [fn, len] of [[roadA, ROAD_A_LEN], [roadB, 900], [roadC, 1500]]) {
  const v = [], idx = [], seg = Math.floor(len / 14);
  for (let i = 0; i <= seg; i++) { const t = i / seg, p = fn(t), q2 = fn(Math.min(t + .004, 1)), dx = q2[0] - p[0], dz = q2[1] - p[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * 5.5, nz = dx / l * 5.5; v.push(p[0] - nx, height(p[0] - nx, p[1] - nz) + .35, p[1] - nz, p[0] + nx, height(p[0] + nx, p[1] + nz) + .35, p[1] + nz); if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8a6a55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; scene.add(m);
}
// paved avenues (the two widened main streets)
{
  const strip = (axis, a, b, t0, t1, seg, dy, hex, jit) => {
    const v = [], c = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = lerp(t0, t1, i / seg);
      for (const s2 of [a, b]) {
        const x = axis === 0 ? t : s2, z = axis === 0 ? s2 : t;
        v.push(x, height(x, z) + dy, z);
        const k = 1 - jit * .5 + R() * jit; c.push(k, k, k);
      }
      if (i < seg) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const ia = g.index.array; for (let i = 0; i < ia.length; i += 3) { const t3 = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = t3; } g.index.needsUpdate = true; g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: hex, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }));
    m.receiveShadow = true; scene.add(m);
    if (dy < .3) { // stone joints: cross seams every 4 units + one centre joint
      const P = (tt, ss) => (axis === 0 ? [tt, ss] : [ss, tt]);
      const sv = [], si = []; let q = 0;
      const quad = (t0q, t1q, s0q, s1q) => {
        for (const [tt, ss] of [[t0q, s0q], [t0q, s1q], [t1q, s1q], [t1q, s0q]]) { const [x, z] = P(tt, ss); sv.push(x, height(x, z) + dy + .03, z); }
        si.push(q, q + 1, q + 2, q, q + 2, q + 3); q += 4;
      };
      for (let t = t0 + 4; t < t1 - 1; t += 4) quad(t - .16, t + .16, a + .25, b - .25);
      quad(t0, t1, -.13, .13);
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); sg.setIndex(si); sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0x4b463f, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, side: THREE.DoubleSide }));
      sm.receiveShadow = true; scene.add(sm);
    }
  };
  const Z0 = -S - 14, Z1 = S + 30;
  strip(1, -8.3, 8.3, Z0, Z1, 130, .12, 0x8a8378, .20);
  strip(0, -8.3, 8.3, Z0, Z1, 130, .16, 0x8a8378, .20);
  strip(1, -8.3, -6.9, Z0, Z1, 130, .52, 0x5f5952, .14);
  strip(1, 6.9, 8.3, Z0, Z1, 130, .52, 0x5f5952, .14);
  strip(0, -8.3, -6.9, Z0, Z1, 130, .56, 0x5f5952, .14);
  strip(0, 6.9, 8.3, Z0, Z1, 130, .56, 0x5f5952, .14);
}
// river
{
  const pts = [], seg = 40; const g = new THREE.BufferGeometry(); const v = [], idx = [];
  for (let i = 0; i <= seg; i++) { const z = lerp(-236, 236, i / seg), x = riverX(z); v.push(x - 9, .3, z, x + 9, .3, z); if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff9a9a, transparent: true, opacity: .75, fog: true })); scene.add(m);
  m.material.color.setRGB(.75, .35, .5);
}

// sea
const seaGeo = new THREE.PlaneGeometry(1900, 1500, 56, 44); seaGeo.rotateX(-Math.PI / 2); seaGeo.translate(120, SEA_Y, 1500);
const seaBase = Float32Array.from(seaGeo.attributes.position.array);
const seaMesh = new THREE.Mesh(seaGeo, new THREE.MeshPhongMaterial({ color: 0x3a86a0, specular: 0xffc9a8, shininess: 70, flatShading: true, transparent: true, opacity: .9 })); seaMesh.receiveShadow = false; scene.add(seaMesh);
let seaCnt = 0;
function animSea(t) { if (((seaCnt++) & 1)) return; const a = seaGeo.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = seaBase[i], z = seaBase[i + 2]; a[i + 1] = SEA_Y + Math.sin(x * .021 + t * .9) * .35 + Math.sin(z * .027 - t * .7) * .3 + Math.sin((x + z) * .05 + t * 1.3) * .12; } seaGeo.attributes.position.needsUpdate = true; }
// ---------- city ----------
const bodyGeo = new THREE.BoxGeometry(1, 1, 1); bodyGeo.translate(0, .5, 0);
{ const p = bodyGeo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const t = p.getY(i) > .5 ? 1 : .5; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = t; } bodyGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
const roofGeo = new THREE.ConeGeometry(.7071, 1, 4); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, .5, 0);
const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true }), roofMat = new THREE.MeshLambertMaterial();
const cells = []; const BL = []; const STR = [];
function mergeGroup(g) {
  g.updateMatrixWorld(true); const by = new Map(), all = [];
  g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position) all.push(o); });
  for (const o of all) { const k = o.material.uuid; if (!by.has(k)) by.set(k, { m: o.material, l: [] }); by.get(k).l.push(o); }
  for (const { m, l } of by.values()) {
    if (l.length < 2) continue; let nv = 0, ni = 0; const gs = l.map(o => { const q = o.geometry.index ? o.geometry : o.geometry; nv += q.attributes.position.count; ni += q.index ? q.index.count : q.attributes.position.count; return q; });
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    l.forEach((o, i) => { const q = gs[i], P = q.attributes.position, N = q.attributes.normal; nm.getNormalMatrix(o.matrixWorld); for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], (vo + j) * 3); if (N) { v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + j) * 3); } } if (q.index) for (let j = 0; j < q.index.count; j++) idx[io + j] = q.index.getX(j) + vo; else for (let j = 0; j < P.count; j++) idx[io + j] = vo + j; vo += P.count; io += q.index ? q.index.count : P.count; });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setIndex(new THREE.BufferAttribute(idx, 1)); G.computeBoundingSphere();
    const M = new THREE.Mesh(G, m); M.castShadow = M.receiveShadow = true; for (const o of l) { o.parent.remove(o); o.geometry === gs[0] || 0; } g.add(M);
  }
}
function mkStr(g, x, z, hw, hd, y0, hh, hp) { const o = [x, z, hw, hd]; OBST.push(o); return { g, x, z, hw, hd, y0, h: hh, hp, hp0: hp, s: 0, t: 0, o, ob: [hw, hd] }; }
const wallK = [0xf4f1ea, 0xe3ecf2, 0xd6e4ee, 0xf0e4d0, 0xe8e0d4], roofK = [0x2f8a90, 0x3a9aa0, 0x2a6a88, 0x4aa8b0, 0x6a7ab8];
function pushPart(B, mesh, idx, m) { B.parts.push([mesh, idx, m.clone()]); }
for (const D of DIST) { const main = D.h === S, hf = D.h;
  for (let lx = -hf; lx < hf; lx += 9) for (let lz = -hf; lz < hf; lz += 9) {
    const ci = Math.round(lx / 9), cj = Math.round(lz / 9);
    if (ci % 6 === 0 || cj % 6 === 0 || ci === -1 || cj === -1) continue;
    if (D.kg && Math.abs(lx) < 40 && Math.abs(lz) < 40) continue;
    if (main) { if (Math.abs(lx) < 46 && Math.abs(lz + 120) < 46) continue; if (Math.abs(lx + 4) < 26 && lz > -40 && lz < 130) continue; if (Math.abs(lx + 4 - riverX(lz + 4)) < 14) continue; }
    cells.push([D.x + lx + 4.5, D.z + lz + 4.5, lx + 4.5, lz + 4.5, hf, !!D.kg]);
  } }
const roofFam = [
  [0x8a4b3a, 0x9a5a34, 0x7a3f38, 0x8d6242],
  [0x4f6a5e, 0x3f5f78, 0x54607a, 0x5b6e68],
  [0x6a4a58, 0x8f7a4a, 0x7c5a48, 0x6b5560]
];
const roofCols = [0x8a4b3a, 0xa8632f, 0x4f6a5e, 0x6a4a58, 0x3f5f78, 0x8f7a4a, 0x7a3f38, 0x54607a], wallCols = [0xe9dfc9, 0xd8c7a6, 0xf2ead8, 0xb89a74, 0xcdbb98];
const NB = cells.length * 2;
const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, NB), roofs = new THREE.InstancedMesh(roofGeo, roofMat, NB);
const slabs = new THREE.InstancedMesh(bodyGeo, roofMat, NB), domeGeo = new THREE.SphereGeometry(.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const domes = new THREE.InstancedMesh(domeGeo, new THREE.MeshLambertMaterial(), NB), fin = new THREE.InstancedMesh(new THREE.ConeGeometry(.5, 1, 5), new THREE.MeshBasicMaterial({ color: 0xffd36b }), NB);
let bi = 0, ri = 0, si = 0, di = 0, fi = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler();
const cc = new THREE.Color();
const domeCols = [0x3fa6a0, 0xd8b04a, 0x6a7ad0];
const winPos = [], OBST = [];
for (const [cx, cz, lx, lz, hf, kg] of cells) {
  const WC = kg ? wallK : wallCols, RC = kg ? roofK : roofCols;
  const fam = kg ? null : roofFam[Math.floor(R() * roofFam.length)];
  const pickRoof = () => fam ? fam[Math.floor(R() * fam.length)] : RC[Math.floor(R() * RC.length)];
  const n = R() < .55 ? 2 : 1;
  const central = 1 - clamp(Math.hypot(lx, lz) / (hf * 1.15), 0, 1);
  for (let k = 0; k < n; k++) {
    const type = R(); const tower = type > .93;
    let w = 4 + R() * 3.4, d = 4 + R() * 3.4, h = 3 + R() * 4 + central * R() * 6 + (R() < .08 ? 8 : 0);
    if (tower) { w = 3 + R(); d = 3 + R(); h = 14 + R() * 12; }
    const px = cx + (n === 2 ? (k ? 2.1 : -2.1) : 0) + (R() - .5) * 1.5, pz = cz + (R() - .5) * 2;
    const ww = n === 2 ? Math.min(w, 3.6) : w;
    const gy = height(px, pz);
    const B = { px, pz, gy, w: ww, d, h, o: OBST.length, parts: [], s: 0, t: 0, hp: 2, wait: 30, w0: winPos.length / 3, w1: 0, bi: -1 }; BL.push(B);
    Q.setFromEuler(E.set(0, (R() - .5) * .08, 0));
    M.compose(V3.set(px, gy, pz), Q, Sc.set(ww, h, d)); bodies.setMatrixAt(bi, M); pushPart(B, bodies, bi, M);
    bodies.setColorAt(bi, cc.setHex(WC[Math.floor(R() * 5)]).multiplyScalar(.85 + R() * .3)); bi++; OBST.push([px, pz, ww / 2 + .2, d / 2 + .2]);
    for (let q = 0, nq = tower ? 4 : 1 + (R() * 2 | 0); q < nq; q++) winPos.push(px + (R() - .5) * ww * .8, gy + 1.2 + R() * (h - 1.6), pz + d * .5 + .1);
    B.w1 = winPos.length / 3;
    if (kg && !tower && type < .5) { M.compose(V3.set(px, gy + h, pz), Q, Sc.set(ww * 1.05, Math.min(ww, d) * .8, d * 1.05)); domes.setMatrixAt(di, M); domes.setColorAt(di, cc.setHex(domeCols[Math.floor(R() * 3)])); pushPart(B, domes, di, M); di++; }
    else if (tower || type < .55) {
      const rh = tower ? 4 + R() * 2 : 2.2 + R() * 2.2, rs = tower ? 1.5 : 1.35;
      M.compose(V3.set(px, gy + h, pz), Q, Sc.set(ww * rs, rh, d * rs)); roofs.setMatrixAt(ri, M); pushPart(B, roofs, ri, M);
      roofs.setColorAt(ri, cc.setHex(pickRoof()).multiplyScalar(.92 + R() * .14)); ri++;
      if (tower) { M.compose(V3.set(px, gy + h + rh, pz), Q, Sc.set(.5, 3, .5)); fin.setMatrixAt(fi, M); pushPart(B, fin, fi, M); fi++; }
    } else if (type < .78) {
      M.compose(V3.set(px, gy + h, pz), Q, Sc.set(ww * 1.12, .7, d * 1.12)); slabs.setMatrixAt(si, M); pushPart(B, slabs, si, M);
      slabs.setColorAt(si, cc.setHex(pickRoof()).multiplyScalar(.94)); si++;
    } else {
      M.compose(V3.set(px, gy + h, pz), Q, Sc.set(ww * .85, h * .55, d * .85)); slabs.setMatrixAt(si, M); pushPart(B, slabs, si, M);
      slabs.setColorAt(si, cc.setHex(WC[Math.floor(R() * 5)])); si++;
      const rh2 = 2.4 + R() * 1.6; M.compose(V3.set(px, gy + h * 1.55, pz), Q, Sc.set(ww * 1.2, rh2, d * 1.2)); roofs.setMatrixAt(ri, M); pushPart(B, roofs, ri, M);
      roofs.setColorAt(ri, cc.setHex(pickRoof())); ri++;
    }
  }
}
bodies.count = bi; roofs.count = ri; slabs.count = si; domes.count = di; fin.count = fi;
const winG = new THREE.BufferGeometry(); winG.setAttribute('position', new THREE.Float32BufferAttribute(winPos, 3));
const winPts = new THREE.Points(winG, new THREE.PointsMaterial({ color: 0xffc878, size: 1.6, sizeAttenuation: true, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false })); winPts.frustumCulled = false; scene.add(winPts);
for (const m of [bodies, roofs, slabs, domes, fin]) { m.instanceMatrix.needsUpdate = true; m.castShadow = m !== fin; m.receiveShadow = m !== fin; scene.add(m); }

// pagodas / towers
function pagoda(x, z, tiers, base) {
  const g = new THREE.Group(); const y0 = height(x, z); let y = y0, w = base;
  const stone = new THREE.MeshLambertMaterial({ color: 0xe8dcc8 }), red = new THREE.MeshLambertMaterial({ color: 0xc43a2e }), dark = new THREE.MeshLambertMaterial({ color: 0x46506a });
  for (let i = 0; i < tiers; i++) {
    const bh = base * .55 * (1 - i * .03);
    const b = new THREE.Mesh(bodyGeo, i % 2 ? red : stone); b.scale.set(w * .72, bh, w * .72); b.position.y = y; g.add(b); y += bh;
    const r = new THREE.Mesh(roofGeo, dark); r.scale.set(w * 1.25, bh * .5, w * 1.25); r.position.y = y; g.add(r); y += bh * .42;
    w *= .87;
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(.25 * w, w * 2.6, 6), new THREE.MeshBasicMaterial({ color: 0xffc860 })); spire.position.y = y + w * 1.3; g.add(spire);
  mergeGroup(g); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, 0, z); scene.add(g); STR.push(mkStr(g, x, z, base * .42, base * .42, y0, y - y0 + w * 2.6, 4)); return y + w * 2.6;
}
function castle(x, z) {
  const g = new THREE.Group(), y0 = height(x, z);
  const stone = new THREE.MeshLambertMaterial({ color: 0x8d8c9c }), white = new THREE.MeshLambertMaterial({ color: 0xf0e8da }), roof = new THREE.MeshLambertMaterial({ color: 0x3e4a64 }), gold = new THREE.MeshBasicMaterial({ color: 0xffd36b });
  const base = new THREE.Mesh(bodyGeo, stone); base.scale.set(64, 16, 64); base.position.y = y0; g.add(base);
  let y = y0 + 16, w = 34;
  for (let i = 0; i < 4; i++) { const h = 9 - i; const b = new THREE.Mesh(bodyGeo, white); b.scale.set(w, h, w * .8); b.position.y = y; g.add(b); y += h; const r = new THREE.Mesh(roofGeo, roof); r.scale.set(w * 1.45, h * .6, w * .8 * 1.45); r.position.y = y; g.add(r); y += h * .45; w *= .72; }
  const fish = new THREE.Mesh(new THREE.ConeGeometry(.8, 3, 5), gold); fish.position.y = y + 1.5; g.add(fish);
  mergeGroup(g); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, 0, z); scene.add(g); STR.push(mkStr(g, x, z, 33, 33, y0, y - y0 + 3, 8)); return y + 3;
}
function palace(x, z) {
  const g = new THREE.Group(), y0 = height(x, z);
  const wall = new THREE.MeshLambertMaterial({ color: 0xf6f2ea }), teal = new THREE.MeshLambertMaterial({ color: 0x2f9aa0, emissive: 0x08282a }), gold = new THREE.MeshBasicMaterial({ color: 0xffd36b });
  const base = new THREE.Mesh(bodyGeo, wall); base.scale.set(70, 12, 52); base.position.y = y0; g.add(base);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(18, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), teal); dome.position.y = y0 + 12; g.add(dome);
  const dh = new THREE.Mesh(new THREE.ConeGeometry(1.3, 9, 6), gold); dh.position.y = y0 + 12 + 18 + 4; g.add(dh);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 34, 10), wall); m.position.set(sx * 33, y0 + 17, sz * 24); g.add(m); const c = new THREE.Mesh(new THREE.ConeGeometry(3.2, 9, 10), teal); c.position.set(sx * 33, y0 + 38.5, sz * 24); g.add(c); const t2 = new THREE.Mesh(new THREE.ConeGeometry(.5, 4, 5), gold); t2.position.set(sx * 33, y0 + 45, sz * 24); g.add(t2); }
  mergeGroup(g); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, 0, z); scene.add(g); STR.push(mkStr(g, x, z, 36, 27, y0, 50, 8)); return y0 + 50;
}
palace(120, 1500);
const beaconTop = castle(0, -120);
pagoda(720, -520, 7, 16); pagoda(-620, 600, 5, 11); pagoda(-120, 100, 6, 12); pagoda(130, 20, 5, 11); pagoda(-80, -60, 5, 9); pagoda(90, 120, 6, 10);
// beacon beam
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3, 520, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
beam.visible = false;
// walls
function walls(cx, cz, S, gate) {
  const wm = new THREE.MeshLambertMaterial({ color: 0x9a98a8 }), rm = new THREE.MeshLambertMaterial({ color: 0x3e4660 });
  const mk = (x, z, sx, sz) => { const gy = height(x, z); const m = new THREE.Mesh(bodyGeo, wm); m.scale.set(sx, 13, sz); m.position.set(x, gy, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
  const L = S * 2 + 14;
  { const t = 3.2; OBST.push([cx, cz - S - 5, L / 2, t], [cx - S - 5, cz, t, L / 2], [cx + S + 5, cz, t, L / 2]); if (gate) OBST.push([cx - 110, cz + S + 5, 87, t], [cx + 110, cz + S + 5, 87, t]); else OBST.push([cx, cz + S + 5, L / 2, t]); }
  mk(cx, cz - S - 5, L, 5); if (gate) { mk(cx - 110, cz + S + 5, 174, 5); mk(cx + 110, cz + S + 5, 174, 5); } else mk(cx, cz + S + 5, L, 5); mk(cx - S - 5, cz, 5, L); mk(cx + S + 5, cz, 5, L);
  const pts = [[-S - 5, -S - 5], [S + 5, -S - 5], [-S - 5, S + 5], [S + 5, S + 5]]; if (gate) pts.push([-30, S + 5], [30, S + 5]);
  for (const [dx, dz] of pts) {
    const x = cx + dx, z = cz + dz, gy = height(x, z);
    const t = new THREE.Mesh(bodyGeo, wm); t.scale.set(14, 24, 14); t.position.set(x, gy, z); t.castShadow = true; scene.add(t);
    const r = new THREE.Mesh(roofGeo, rm); r.scale.set(19, 10, 19); r.position.set(x, gy + 24, z); r.castShadow = true; scene.add(r);
  }
}
walls(0, 0, S, true); walls(720, -520, 90, false); walls(-620, 600, 60, false);
// bridge
{
  const bm = new THREE.MeshLambertMaterial({ color: 0xc79a70 });
  const z = 60, x = riverX(z); const deck = new THREE.Mesh(bodyGeo, bm); deck.scale.set(34, 1.4, 8); deck.position.set(x, 2.4, z); scene.add(deck);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(10, .8, 5, 12, Math.PI), bm); arch.rotation.y = 0; arch.position.set(x, 0, z + 4); scene.add(arch);
}
// torii gates + stone lanterns along roads
{
  const gates = [];
  for (const [fn, ts] of [[roadA, [.05, .22, .42, .62, .82, .96]], [roadB, [.1, .3, .5, .7, .92]], [roadC, [.3, .55, .75, .93]]]) for (const t of ts) { const p = fn(t), q2 = fn(Math.min(t + .004, 1)); gates.push([p[0], p[1], Math.atan2(-(q2[0] - p[0]), -(q2[1] - p[1])), 1]); }
  gates.push([0, S + 34, 0, 1.7], [riverX(-60) , -60, 0, 1.2]);
  const pil = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5, .6, 1, 8), new THREE.MeshLambertMaterial({ color: 0xc43a2e, emissive: 0x2a0808 }), gates.length * 2);
  const bm = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0xc43a2e, emissive: 0x2a0808 }), gates.length * 2);
  const topb = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0x1c1822 }), gates.length);
  let pi = 0, bj = 0;
  gates.forEach(([x, z, ang, k], gi) => {
    const gy = height(x, z), hh = 11 * k, ww = 7 * k, c = Math.cos(ang), sn = Math.sin(ang); Q.setFromEuler(E.set(0, ang, 0));
    for (const sx of [-1, 1]) { M.compose(V3.set(x + c * ww * sx, gy + hh / 2, z - sn * ww * sx), Q, Sc.set(k, hh, k)); pil.setMatrixAt(pi++, M); }
    M.compose(V3.set(x, gy + hh * .8, z), Q, Sc.set(ww * 2.2, .8 * k, .7 * k)); bm.setMatrixAt(bj++, M);
    M.compose(V3.set(x, gy + hh + .5 * k, z), Q, Sc.set(ww * 2.9, 1.1 * k, 1.1 * k)); bm.setMatrixAt(bj++, M);
    M.compose(V3.set(x, gy + hh + 1.35 * k, z), Q, Sc.set(ww * 3, .3 * k, 1.2 * k)); topb.setMatrixAt(gi, M);
  });
  for (const m of [pil, bm, topb]) { m.castShadow = true; scene.add(m); }
  const lp = [];
  for (const fn of [roadA, roadB]) for (let t = .03; t < 1; t += .03) { const p = fn(t), q2 = fn(Math.min(t + .004, 1)), l = Math.hypot(q2[0] - p[0], q2[1] - p[1]) || 1, nx = -(q2[1] - p[1]) / l * 7, nz = (q2[0] - p[0]) / l * 7; for (const sg of [-1, 1]) lp.push(p[0] + nx * sg, p[1] + nz * sg); }
  const LM = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0x8d8c9c }), lp.length / 2); const lg = [];
  for (let i = 0; i < lp.length; i += 2) { const gy = height(lp[i], lp[i + 1]); Q.identity(); M.compose(V3.set(lp[i], gy, lp[i + 1]), Q, Sc.set(.9, 2.4, .9)); LM.setMatrixAt(i / 2, M); lg.push(lp[i], gy + 2.7, lp[i + 1]); }
  scene.add(LM);
  const lgg = new THREE.BufferGeometry(); lgg.setAttribute('position', new THREE.Float32BufferAttribute(lg, 3));
  const lights = new THREE.Points(lgg, new THREE.PointsMaterial({ color: 0xffb860, size: 4, sizeAttenuation: true, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })); lights.frustumCulled = false; scene.add(lights);
}
// trees
let treesMesh, pineMesh;
{
  const tg = new THREE.IcosahedronGeometry(1, 0); tg.translate(0, 1.2, 0);
  const tm = new THREE.MeshLambertMaterial({ color: 0xffffff }), NT = 2600;
  const T = new THREE.InstancedMesh(tg, tm, NT); let n = 0, tries = 0;
  while (n < NT && tries++ < 40000) {
    let x, z; if (R() < .72) { const D = DIST[Math.floor(R() * 3)]; x = D.x + (R() - .5) * 760; z = D.z + (R() - .5) * 760; } else { x = (R() - .5) * 3000; z = (R() - .5) * 3000; }
    const ed = distEq(x, z); if (ed < 14 && !(ed < -10 && R() < .16)) continue;
    const h = height(x, z); if (h > 90 || h < .5) continue;
    if (Math.abs(x - riverX(z)) < 10 && Math.abs(z) < 240) continue;
    const s = 2.2 + R() * 2.8; Q.setFromEuler(E.set(R() * 3, R() * 6, 0));
    M.compose(V3.set(x, h - .3, z), Q, Sc.set(s, s * (.9 + R() * .5), s)); T.setMatrixAt(n, M);
    { const kk = R(); T.setColorAt(n, kk < .42 ? cc.setRGB(.9 + R() * .1, .5 + R() * .2, .62 + R() * .15) : kk < .56 ? cc.setRGB(.8, .36 + R() * .2, .12) : cc.setRGB(.2 + R() * .12, .38 + R() * .2, .18 + R() * .06)); } n++;
  }
  T.count = n; T.receiveShadow = true; scene.add(T); treesMesh = T; T.userData.n = n;
  // rocks
  const rg = new THREE.IcosahedronGeometry(1, 0), RM = new THREE.InstancedMesh(rg, new THREE.MeshLambertMaterial({ color: 0xffffff }), 900); let k = 0;
  for (let t = 0; k < 900 && t < 20000; t++) { const x = (R() - .5) * 3600, z = (R() - .5) * 3600, h = height(x, z); if (h < 25 || distEq(x, z) < 30) continue; const s = 1.5 + R() * R() * 9; Q.setFromEuler(E.set(R() * 3, R() * 6, R() * 3)); M.compose(V3.set(x, h - s * .2, z), Q, Sc.set(s * 1.3, s * .8, s)); RM.setMatrixAt(k, M); const g = .32 + R() * .2; RM.setColorAt(k, cc.setRGB(g, g * .85, g * 1.05)); k++; }
  RM.count = k; scene.add(RM);
  function mergeG(gs) { const pos = [], nor = []; for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return m; }
  const pg = mergeG([new THREE.ConeGeometry(1.9, 2.6, 5).translate(0, 1.8, 0), new THREE.ConeGeometry(1.4, 2.2, 5).translate(0, 3.5, 0), new THREE.ConeGeometry(.95, 1.8, 5).translate(0, 4.8, 0)]);
  const NP = 1600, PM = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial(), NP); let pn = 0;
  for (let t = 0; pn < NP && t < 30000; t++) { const x = (R() - .5) * 3800, z = (R() - .5) * 3800, h = height(x, z); if (h < 6 || h > 230 || distEq(x, z) < 22) continue; if (Math.abs(x - riverX(z)) < 12 && Math.abs(z) < 240) continue; if (roadDist(x, z) < 12) continue; const s2 = 1.5 + R() * 1.8; Q.setFromEuler(E.set(0, R() * 6, 0)); M.compose(V3.set(x, h - .2, z), Q, Sc.set(s2, s2 * (1 + R() * .5), s2)); PM.setMatrixAt(pn, M); PM.setColorAt(pn, cc.setRGB(.07 + R() * .06, .2 + R() * .1, .16 + R() * .06)); pn++; }
  PM.count = pn; PM.userData.n = pn; PM.castShadow = true; PM.receiveShadow = true; scene.add(PM); pineMesh = PM;
}
// split static instanced props into 5x5 map cells so the GPU skips the ones off-screen
const treeCells = [];
function chunkInst(im, C) {
  scene.remove(im); const n = im.count, m = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color(), bk = Array.from({ length: C * C }, () => []);
  for (let i = 0; i < n; i++) { im.getMatrixAt(i, m); v.setFromMatrixPosition(m); bk[clamp(Math.floor((v.z + 2000) / 4000 * C), 0, C - 1) * C + clamp(Math.floor((v.x + 2000) / 4000 * C), 0, C - 1)].push(i); }
  const out = [];
  for (const L of bk) { if (!L.length) continue; const c = new THREE.InstancedMesh(im.geometry, im.material, L.length); L.forEach((i, j) => { im.getMatrixAt(i, m); c.setMatrixAt(j, m); if (im.instanceColor) { col.fromBufferAttribute(im.instanceColor, i); c.setColorAt(j, col); } }); c.userData.n = L.length; c.castShadow = im.castShadow; c.receiveShadow = im.receiveShadow; c.instanceMatrix.needsUpdate = true; if (c.instanceColor) c.instanceColor.needsUpdate = true; c.computeBoundingSphere(); scene.add(c); out.push(c); }
  return out;
}
{ const kids = scene.children.filter(o => o.isInstancedMesh && o.count > 800); for (const o of kids) { if (o === treesMesh || o === pineMesh) treeCells.push(...chunkInst(o, 3)); else if (o.material.type === 'MeshLambertMaterial' && o.geometry.type === 'IcosahedronGeometry') treeCells.push(...chunkInst(o, 3)); } }

// ---------- armies ----------
const armyGeo = new THREE.ConeGeometry(.5, 1.55, 6, 1, true); armyGeo.translate(0, .775, 0);
const headGeo = new THREE.SphereGeometry(.26, 5, 3); headGeo.translate(0, 1.78, 0);
const blocks = [[0, 60, 50, 36], [0, 6, 44, 26], [720, -440, 50, 30], [-620, 660, 36, 24]];
const kim = [0xe86a8a, 0xf2a0b8, 0x4a62b8, 0x2a3a78, 0xf0e6d0, 0xd8483a, 0x6fae8a, 0xe8b84a];
const armyPos = []; let totalFoe = 0; const bobTime = { value: 0 };
for (const [cx, cz, w, d] of blocks) for (let x = -w / 2; x < w / 2; x += 3.4) for (let z = -d / 2; z < d / 2; z += 3.4) armyPos.push([cx + x + (R() - .5) * 2.2, cz + z + (R() - .5) * 2.2, R() < .5 ? 0 : 1, 3 + R() * 7]);
for (const D of DIST) { const n = D.h === S ? 560 : D.h > 80 ? 260 : 140; for (let i = 0; i < n; i++) { const lane = Math.floor((R() * 2 - 1) * D.h / 54) * 54 + 4.5; if (R() < .5) armyPos.push([D.x + lane + (R() - .5) * 3, D.z + (R() * 2 - 1) * (D.h - 6), 1, 6 + R() * 22]); else armyPos.push([D.x + (R() * 2 - 1) * (D.h - 6), D.z + lane + (R() - .5) * 3, 0, 6 + R() * 22]); } }
for (const fn of [roadA, roadB, roadC]) for (let i = 0; i < 160; i++) { const p = fn(R()); armyPos.push([p[0] + (R() - .5) * 6, p[1] + (R() - .5) * 6, R() < .5 ? 0 : 1, 5 + R() * 14]); }
for (let i = armyPos.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = armyPos[i]; armyPos[i] = armyPos[j]; armyPos[j] = t; }
const army = new THREE.InstancedMesh(armyGeo, new THREE.MeshLambertMaterial({ vertexColors: false }), armyPos.length);
army.material.onBeforeCompile = sh => {
  sh.uniforms.uTime = bobTime;
  sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  float ph=instanceMatrix[3].x*.9+instanceMatrix[3].z*.55;
  transformed.y+=abs(sin(uTime*3.+ph))*.12*step(.01,instanceMatrix[0][0]);
  transformed.x+=sin(uTime*2.+ph)*.06;`);
};
{ let i = 0; for (const [x, z] of armyPos) { const y = height(x, z); Q.identity(); M.compose(V3.set(x, y, z), Q, Sc.set(1, .9 + R() * .3, 1)); army.setMatrixAt(i, M); const t = R(); army.setColorAt(i, cc.setHex(R() < .1 ? 0x23223a : kim[Math.floor(R() * kim.length)]).multiplyScalar(.85 + t * .3)); i++; } totalFoe = armyPos.length; }
army.frustumCulled = false; army.castShadow = false; scene.add(army);
const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), armyPos.length); heads.instanceMatrix = army.instanceMatrix; heads.frustumCulled = false; heads.count = armyPos.length;
heads.material.onBeforeCompile = army.material.onBeforeCompile; scene.add(heads);
// NPC variety: skin tones, hats and sashes (same matrices as the body, so no extra per-frame work)
const SKIN = [0xf0c09a, 0xe0a67e, 0xc98a62, 0xa8704c], HATC = [0xd9b45a, 0xd9b45a, 0xc9a24a, 0x2a2a44, 0x7a2a3a, 0x3a5a6a], SASH = [0xf2d36a, 0xd8483a, 0xf4f1ea, 0x2f8a90, 0x6a3a8a];
const hatGeo = new THREE.ConeGeometry(.44, .22, 5, 1, true); hatGeo.translate(0, 2.0, 0); const sashGeo = new THREE.CylinderGeometry(.285, .3, .14, 5, 1, true); sashGeo.translate(0, .85, 0);
const hats = new THREE.InstancedMesh(hatGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), armyPos.length), sashes = new THREE.InstancedMesh(sashGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), armyPos.length);
const npcShadow = new THREE.InstancedMesh((() => { const g = new THREE.CircleGeometry(1.25, 8); g.rotateX(-Math.PI / 2); g.translate(0, .12, 0); return g; })(), new THREE.MeshBasicMaterial({ color: 0x1a1020, transparent: true, opacity: .28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), armyPos.length);
npcShadow.instanceMatrix = army.instanceMatrix; npcShadow.frustumCulled = false; npcShadow.count = armyPos.length; npcShadow.renderOrder = 1; scene.add(npcShadow);
for (const m of [hats, sashes]) { m.instanceMatrix = army.instanceMatrix; m.frustumCulled = false; m.count = armyPos.length; m.material.onBeforeCompile = army.material.onBeforeCompile; scene.add(m); }
for (let i = 0; i < armyPos.length; i++) { heads.setColorAt(i, cc.setHex(SKIN[(R() * SKIN.length) | 0])); hats.setColorAt(i, cc.setHex(HATC[(R() * HATC.length) | 0])); sashes.setColorAt(i, cc.setHex(SASH[(R() * SASH.length) | 0])); }
const alive = new Uint8Array(armyPos.length).fill(1), npcPanic = new Float32Array(armyPos.length);
// boats
const BN = 14, boatG = mergeCol([[new THREE.BoxGeometry(2.6, 1.3, 9), 0x5a3a2a], [(() => { const g = new THREE.BoxGeometry(.2, 8, .2); g.translate(0, 5, .5); return g; })(), 0x3a2a22], [(() => { const g = new THREE.BoxGeometry(.12, 6.5, 4.4); g.translate(0, 5.4, -1.6); return g; })(), 0xf6e8d2], [(() => { const g = new THREE.BoxGeometry(.9, .9, .9); g.translate(0, 1.2, 3.6); return g; })(), 0xc43a2e]]);
const boats = new THREE.InstancedMesh(boatG, new THREE.MeshLambertMaterial({ vertexColors: true }), BN); boats.frustumCulled = false; boats.castShadow = true; scene.add(boats);
const boatD = []; for (let i = 0; i < BN; i++) boatD.push({ th: -.6 + (i / BN) * 4.0 + R() * .15, r: 290 + R() * 230, sp: .02 + R() * .03, ph: R() * 6.28, am: .25 + R() * .25 });
const bq = new THREE.Quaternion(), bm4 = new THREE.Matrix4(), bv = new THREE.Vector3(), bs = new THREE.Vector3(1, 1, 1), be = new THREE.Euler();
function animBoats(t) { for (let i = 0; i < BN; i++) { const b = boatD[i], th = b.th + Math.sin(t * b.sp + b.ph) * b.am, dth = Math.cos(t * b.sp + b.ph) * b.am * b.sp; const x = 120 + Math.cos(th) * b.r / .8 * .8, z = 1500 + Math.sin(th) * b.r; const yaw = Math.atan2(-(-Math.sin(th)) * Math.sign(dth || 1), -(Math.cos(th)) * Math.sign(dth || 1)); be.set(Math.sin(t * 1.1 + b.ph) * .05, yaw, Math.sin(t * .9 + b.ph) * .06); bq.setFromEuler(be); bv.set(x, SEA_Y + .3 + Math.sin(t * 1.3 + b.ph) * .25, z); bm4.compose(bv, bq, bs); boats.setMatrixAt(i, bm4); } boats.instanceMatrix.needsUpdate = true; }
function setQuality(q) {
  quality = q; try { localStorage.setItem('ember-q', q); } catch (e) { }
  const o = QP[q], dpr = window.devicePixelRatio || 1; camera.far = o.far; camera.updateProjectionMatrix(); dprCap = Math.min(dpr, o.cap); drsMax = 0; scale = P.get('q') ? parseFloat(P.get('q')) : Math.min(dprCap, o.s);
  if (o.sh) { sun.castShadow = true; if (sun.shadow.mapSize.x !== o.sh) { sun.shadow.mapSize.set(o.sh, o.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } } else sun.castShadow = false;
  army.count = heads.count = hats.count = sashes.count = Math.floor(armyPos.length * o.army); faceMs.forEach(m => { m.count = army.count; m.visible = q !== 'low'; }); totalFoe = 0; for (let i = 0; i < army.count; i++) { totalFoe++; }
  for (const c of treeCells) c.count = Math.floor(c.userData.n * o.tree); winPts.visible = q !== 'low'; boats.count = q === 'low' ? 5 : BN;
  st.kills = 0; resize();
  document.querySelectorAll('.qb').forEach(b => b.classList.toggle('sel', b.dataset.q === q));
  const nm = { low: 'خفيف', mid: 'متوسط', high: 'عالي' }[q]; const bq = $('bQ'); if (bq) bq.textContent = nm;
}
// farm fields
{
  const fc = [0x7a8a4a, 0x9a8a4a, 0x6a7a52, 0xa07a4a, 0x8a5a58, 0x8f9a60], F = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial(), 520); let k = 0;
  for (let t = 0; k < 520 && t < 8000; t++) { const D = DIST[Math.floor(R() * 3)]; const a = R() * 6.28, rr = D.h * 1.2 + 40 + R() * 160; const x = D.x + Math.cos(a) * rr, z = D.z + Math.sin(a) * rr; if (distEq(x, z) < 22 || height(x, z) > 12) continue; let bad = false; for (const [bx, bz, bw, bd] of blocks) if (Math.abs(x - bx) < bw / 2 + 20 && Math.abs(z - bz) < bd / 2 + 20) bad = true; if (bad) continue; const w = 14 + R() * 22, d2 = 10 + R() * 16; Q.setFromEuler(E.set(0, Math.floor(R() * 2) * 1.5708 + (R() - .5) * .1, 0)); M.compose(V3.set(x, height(x, z) - .1, z), Q, Sc.set(w, .5, d2)); F.setMatrixAt(k, M); F.setColorAt(k, cc.setHex(fc[Math.floor(R() * 6)]).multiplyScalar(.8 + R() * .3)); k++; }
  F.count = k; F.receiveShadow = true; scene.add(F);
}
// banners
{
  const bg = new THREE.BoxGeometry(.25, 9, .25); bg.translate(0, 4.5, 0);
  const flag = new THREE.BoxGeometry(1, 4.2, .06); flag.translate(.7, 6.4, 0);
  const B = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: 0x3a2a30 }), 120), F = new THREE.InstancedMesh(flag, new THREE.MeshBasicMaterial({ color: 0xffffff }), 120);
  for (let i = 0; i < 120; i++) { const [x, z] = armyPos[Math.floor(R() * armyPos.length)]; const y = height(x, z); Q.identity(); M.compose(V3.set(x, y, z), Q, Sc.set(1, 1, 1)); B.setMatrixAt(i, M); F.setMatrixAt(i, M); F.setColorAt(i, cc.setHex([0xc41f2a, 0xf4f0e6, 0x2a3a78][Math.floor(R() * 3)])); }
  scene.add(B, F);
}

// ---------- particles (fire / embers) ----------
const pK = new Float32Array(1800); const PN = 1800; const pPos = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3), pAge = new Float32Array(PN).fill(1), pLife = new Float32Array(PN).fill(1), pSize = new Float32Array(PN), pA = new Float32Array(PN).fill(1), pAng = new Float32Array(PN);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('aAge', new THREE.BufferAttribute(pA, 1)); pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('aKind', new THREE.BufferAttribute(pK, 1)); pGeo.setAttribute('aAng', new THREE.BufferAttribute(pAng, 1));
const petalTex = (() => {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), cx = S * .5;
  const petal = () => {
    g.beginPath();
    g.moveTo(cx, S * .10);
    g.bezierCurveTo(S * .74, S * .13, S * .80, S * .52, S * .64, S * .84);
    g.quadraticCurveTo(cx, S * .97, S * .36, S * .84);
    g.bezierCurveTo(S * .20, S * .52, S * .26, S * .13, cx, S * .10);
    g.closePath();
  };
  petal();
  const grd = g.createRadialGradient(cx, S * .46, S * .04, cx, S * .46, S * .52);
  grd.addColorStop(0, '#fff2f7'); grd.addColorStop(.55, '#ffc2d6'); grd.addColorStop(1, '#ee7ba3');
  g.fillStyle = grd; g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(cx - S * .13, S * .03); g.quadraticCurveTo(cx, S * .26, cx + S * .13, S * .03); g.closePath(); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.save(); petal(); g.clip();
  g.strokeStyle = 'rgba(196,58,102,.34)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx, S * .24); g.quadraticCurveTo(cx + S * .04, S * .58, cx, S * .90); g.stroke();
  g.beginPath(); g.moveTo(cx, S * .24); g.quadraticCurveTo(cx - S * .12, S * .55, cx - S * .06, S * .86); g.stroke();
  g.restore();
  petal();
  g.strokeStyle = 'rgba(214,96,136,.55)'; g.lineWidth = 1.6; g.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
})();
partMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 400 } },
  vertexShader: `attribute float aAge;attribute float aSize;attribute float aKind;attribute float aAng;varying float vK;varying float vA;varying float vAng;uniform float uScale;void main(){vA=aAge;vK=aKind;vAng=aAng;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*(1.-aAge*.45)*uScale/max(-mv.z,1.);}`,
  fragmentShader: `varying float vA;varying float vK;varying float vAng;void main(){vec2 p=gl_PointCoord-.5;
  float r=length(p)*2.;if(r>1.)discard;float s=pow(1.-r,1.6);
  vec3 c=mix(vec3(1.,.95,.55),vec3(1.,.42,.06),smoothstep(0.,.3,vA));c=mix(c,vec3(.55,.06,.03),smoothstep(.3,.9,vA));
  if(vK>1.5){gl_FragColor=vec4(vec3(.95,.72,.5)*s*.5,s*.45*(1.-vA));return;}
  gl_FragColor=vec4(c*(1.6-vA)*s,s*(1.-vA)*(1.-vA));}`
});
const points = new THREE.Points(pGeo, partMat); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
// petals: own buffer + normal blending so the sprite keeps its colour instead of glowing white
const QN = 760;
const qPos = new Float32Array(QN * 3), qVel = new Float32Array(QN * 3), qAge = new Float32Array(QN).fill(1), qLife = new Float32Array(QN).fill(1), qSize = new Float32Array(QN), qA = new Float32Array(QN).fill(1), qAng = new Float32Array(QN);
const qGeo = new THREE.BufferGeometry();
qGeo.setAttribute('position', new THREE.BufferAttribute(qPos, 3));
qGeo.setAttribute('aAge', new THREE.BufferAttribute(qA, 1));
qGeo.setAttribute('aSize', new THREE.BufferAttribute(qSize, 1));
qGeo.setAttribute('aAng', new THREE.BufferAttribute(qAng, 1));
const petalMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.NormalBlending, uniforms: { uScale: { value: 400 }, uPetal: { value: petalTex } },
  vertexShader: `attribute float aAge;attribute float aSize;attribute float aAng;varying float vA;varying float vAng;varying float vF;uniform float uScale;void main(){vA=aAge;vAng=aAng;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;float d=max(-mv.z,1.);vF=mix(.05,1.,smoothstep(4.,28.,d));float sc=mix(.30,1.,smoothstep(5.,28.,d));gl_PointSize=min(aSize*sc*(1.-aAge*.4)*uScale/d,44.);}`,
  fragmentShader: `uniform sampler2D uPetal;varying float vA;varying float vAng;varying float vF;void main(){vec2 p=gl_PointCoord-.5;float ca=cos(vAng),sa=sin(vAng);vec2 uv=vec2(p.x*ca-p.y*sa,p.x*sa+p.y*ca)+.5;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)discard;vec4 tx=texture2D(uPetal,uv);if(tx.a<.06)discard;gl_FragColor=vec4(tx.rgb,tx.a*(1.-vA*vA)*vF);}`
});
const petalPts = new THREE.Points(qGeo, petalMat); petalPts.frustumCulled = false; petalPts.renderOrder = 6; scene.add(petalPts); pmU = petalMat; pmU.uniforms.uScale.value = innerHeight * scale * .25;
let qHead = 0;
let pHead = 0;
function emit(x, y, z, vx, vy, vz, life, size, kind = 0) {
  if (kind === 1) { const j = qHead; qHead = (qHead + 1) % QN; qPos[j * 3] = x; qPos[j * 3 + 1] = y; qPos[j * 3 + 2] = z; qVel[j * 3] = vx; qVel[j * 3 + 1] = vy; qVel[j * 3 + 2] = vz; qAge[j] = 0; qLife[j] = life; qSize[j] = size; qAng[j] = Math.random() * 6.283; return; }
  pK[pHead] = kind; const i = pHead; pAng[i] = Math.random() * 6.283; pHead = (pHead + 1) % PN; pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z; pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz; pAge[i] = 0; pLife[i] = life; pSize[i] = size; }
function stepParticles(dt) {
  for (let i = 0; i < PN; i++) {
    if (pAge[i] >= 1) { pA[i] = 1; pSize[i] = 0; continue; }
    pAge[i] += dt / pLife[i]; pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt; if (pK[i] > .5) { pVel[i * 3 + 1] -= 2.2 * dt; pVel[i * 3] += Math.sin(st.t * 2.3 + i * 1.7) * 2.5 * dt; pVel[i * 3 + 2] += Math.cos(st.t * 1.9 + i) * 2.5 * dt; } else pVel[i * 3 + 1] += 5 * dt; pA[i] = Math.min(pAge[i], 1);
  }
  pGeo.attributes.position.needsUpdate = pGeo.attributes.aAge.needsUpdate = pGeo.attributes.aSize.needsUpdate = pGeo.attributes.aKind.needsUpdate = true;
  for (let i = 0; i < QN; i++) {
    if (qAge[i] >= 1) { qA[i] = 1; qSize[i] = 0; continue; }
    qAge[i] += dt / qLife[i]; qPos[i * 3] += qVel[i * 3] * dt; qPos[i * 3 + 1] += qVel[i * 3 + 1] * dt; qPos[i * 3 + 2] += qVel[i * 3 + 2] * dt;
    qVel[i * 3 + 1] -= 2.2 * dt; qVel[i * 3] += Math.sin(st.t * 2.3 + i * 1.7) * 2.5 * dt; qVel[i * 3 + 2] += Math.cos(st.t * 1.9 + i) * 2.5 * dt;
    qA[i] = Math.min(qAge[i], 1);
  }
  qGeo.attributes.position.needsUpdate = qGeo.attributes.aAge.needsUpdate = qGeo.attributes.aSize.needsUpdate = true;
}
// city fires
const fires = []; for (let i = 0; i < 26; i++) { const x = (R() - .5) * 340, z = (R() - .5) * 340; fires.push([x, height(x, z) + 6 + R() * 6, z]); }
for (let i = 0; i < 14; i++) { const x = 720 + (R() - .5) * 150, z = -520 + (R() - .5) * 150; fires.push([x, height(x, z) + 6, z]); }
for (const [x, z] of armyPos.filter((_, i) => i % 400 === 0)) fires.push([x, height(x, z) + 1, z]);
fires.length = 0;

// ---------- hero ----------
const hero = new THREE.Group(), lean = new THREE.Group(); hero.add(lean); hero.rotation.order = 'YXZ';
const outMat = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*.05,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.05,.02,.1,1.);}' });
function part(geo, color, x, y, z, o = {}) {
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: o.em ?? 0x120a22, side: o.ds ? THREE.DoubleSide : THREE.FrontSide }));
  m.position.set(x, y, z); if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.sc) m.scale.set(...o.sc);
  if (!o.noOut) { m.add(new THREE.Mesh(geo, outMat)); } lean.add(m); return m;
}
{
  const haori = 0x15121c, haori2 = 0x2a2230, gold = 0xe0b050, skin = 0xe8b08a, hair = 0x15101c, hakama = 0x3a4a6a, red = 0xc43a2e, white = 0xf0e8da;
  for (const sx of [-1, 1]) { part(new THREE.CylinderGeometry(.2, .15, 1.2, 8), hakama, sx * .22, -.2, .05); part(new THREE.BoxGeometry(.3, .16, .55), white, sx * .22, -.85, -.08); }
  part(new THREE.ConeGeometry(1.15, 3.4, 14, 1, true), 0x16121a, 0, .1, .1, { ds: true, noOut: true, em: 0x2e2008 });
  part(new THREE.ConeGeometry(1.16, .5, 14, 1, true), 0xd9a441, 0, -1.35, .1, { ds: true, noOut: true, em: 0x6a4a10 });
  for (let k = 0; k < 5; k++) part(new THREE.BoxGeometry(.16, 1.7, .03), 0xc8963a, Math.sin(k * 1.26) * .62, .2, Math.cos(k * 1.26) * .62 + .12, { noOut: true, em: 0x5a3c0a });
  part(new THREE.TorusGeometry(.5, .08, 5, 14), red, 0, 1.0, 0, { rx: Math.PI / 2, noOut: true });
  part(new THREE.CylinderGeometry(.45, .55, 1.0, 10), haori, 0, 1.45, 0);
  part(new THREE.BoxGeometry(.2, .75, .05), white, 0, 1.5, -.47, { noOut: true });
  for (const sx of [-1, 1]) {
    part(new THREE.BoxGeometry(.85, .09, .7), haori2, sx * .62, 1.92, 0, { rz: sx * -.18 });
    part(new THREE.CylinderGeometry(.14, .12, 1.0, 8), 0xb02a22, sx * 1.0, 1.55, -.05, { rz: -sx * 1.15 });
    part(new THREE.ConeGeometry(.34, .6, 8, 1, true), 0xb02a22, sx * 1.52, 1.3, -.1, { rz: -sx * 1.15 + Math.PI, ds: true, noOut: true });
    part(new THREE.SphereGeometry(.11, 6, 5), skin, sx * 1.72, 1.2, -.1, { noOut: true });
  }
  part(new THREE.SphereGeometry(.34, 12, 10), skin, 0, 2.15, 0);
  part(new THREE.ConeGeometry(1.05, .62, 16, 1, true), 0x7a5a30, 0, 2.5, 0, { ds: true, noOut: true, em: 0x2a1c08 });
  part(new THREE.CylinderGeometry(.05, .05, .3, 6), 0x2a1c0c, 0, 2.84, 0, { noOut: true });
  part(new THREE.TorusGeometry(.355, .05, 5, 16), red, 0, 1.98, 0, { rx: Math.PI / 2, noOut: true });
  for (const sx of [-1, 1]) part(new THREE.BoxGeometry(.07, .1, .04), 0x120a1c, sx * .13, 2.12, -.33, { noOut: true });
  part(new THREE.BoxGeometry(.07, .07, 1.9), 0x12121c, -.55, .98, .5, { noOut: true });
  part(new THREE.CylinderGeometry(.14, .14, .03, 10), gold, -.55, .98, -.42, { rx: Math.PI / 2, noOut: true });
  part(new THREE.BoxGeometry(.09, .09, .45), 0x222244, -.55, .98, -.62, { noOut: true });
  const capeG = new THREE.PlaneGeometry(.6, 3.0, 3, 8); capeG.translate(0, -1.5, 0);
  const cape = new THREE.Mesh(capeG, new THREE.MeshLambertMaterial({ color: 0xc43a2e, emissive: 0x2a0a08, side: THREE.DoubleSide })); cape.position.set(0, 2.0, .42); lean.add(cape); hero.userData.cape = cape;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,220,140,.8)'], [.4, 'rgba(255,120,30,.35)'], [1, 'rgba(255,70,10,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(5, 5, 1); glow.position.y = -1.4; lean.add(glow); hero.userData.glow = glow;
  lean.rotation.x = -.2; hero.scale.setScalar(1.05);
}
hero.traverse(o => { if (o.isMesh && o.material !== outMat) o.castShadow = true; }); scene.add(hero);

// ---------- rings, fireballs ----------
const ringPts = [[0, 70, 50], [-10, 80, -20], [-60, 75, -90], [0, 110, -160], [90, 70, -60], [130, 80, 60], [180, 90, 330], [400, 100, 150], [560, 110, -150], [720, 95, -520], [700, 100, -420], [300, 120, -200], [0, 95, -30]].map(p => new THREE.Vector3(p[0], Math.max(p[1], height(p[0], p[2]) + 45), p[2]));
const NR = ringPts.length;
const POIS = [{ n: 'قلعة الغروب', x: 0, z: -120, r: 140 }, { n: 'مدينة الجسور', x: 720, z: -520, r: 170 }, { n: 'قرية الكرز', x: -620, z: 600, r: 150 }, { n: 'طريق البوابات الحمراء', x: 380, z: 150, r: 90 }, { n: 'جبل الغيم', x: -700, z: -1000, r: 650 }, { n: 'معبد النهر', x: 130, z: 20, r: 80 }, { n: 'بحر الغروب', x: 120, z: 1150, r: 190 }, { n: 'المملكة الشراعية', x: 120, z: 1500, r: 130 }];
let disc = 0;
const ringGeo = new THREE.TorusGeometry(15, 1, 8, 36);
const ringMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd36b, fog: false })); scene.add(ringMesh);
const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(15, 3.2, 8, 36), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ringMesh.add(ringGlow);
const ringBeam = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 200, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); scene.add(ringBeam);
let ringI = 0, ringsDone = 0;
const ringNormal = new THREE.Vector3();
function placeRing() {
  const p = ringPts[ringI], n = ringPts[(ringI + 1) % ringPts.length];
  ringMesh.position.copy(p); ringNormal.copy(n).sub(p).setY(0).normalize(); ringMesh.rotation.set(0, Math.atan2(ringNormal.x, ringNormal.z), 0);
  ringBeam.position.set(p.x, p.y + 100, p.z);
}
const balls = []; const ballMat = new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,250,200,1)'], [.3, 'rgba(255,170,50,.8)'], [1, 'rgba(255,60,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
const shocks = []; const shockGeo = new THREE.RingGeometry(.8, 1, 32); shockGeo.rotateX(-Math.PI / 2);

// ---------- game state ----------
const st = { mode: 'fly', hp: 100, wanted: 0, bounty: 0, run: false, yaw: 0, pitch: -.12, roll: 0, speed: 45, x: 0, y: 120, z: 293, score: 0, kills: 0, boost: 0, t: 0 };
window.__st = st;
const input = { x: 0, y: 0, boost: false, fire: false };
const keys = {};
addEventListener('keydown', e => { keys[e.code] = 1; if (e.code === 'Space') input.fire = true; });
addEventListener('keyup', e => { keys[e.code] = 0; });
// touch stick
const zone = $('zone'), stickEl = $('stick'), knob = $('knob'); let sid = null, ox = 0, oy = 0;
zone.addEventListener('pointerdown', e => { if (sid !== null) return; sid = e.pointerId; zone.setPointerCapture(sid); ox = e.clientX; oy = e.clientY; stickEl.style.display = 'block'; stickEl.style.left = ox + 'px'; stickEl.style.top = oy + 'px'; });
zone.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; const dx = e.clientX - ox, dy = e.clientY - oy, m = Math.hypot(dx, dy), k = m > 55 ? 55 / m : 1; input.x = clamp(dx * k / 55, -1, 1); input.y = clamp(-dy * k / 55, -1, 1); knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; });
const endS = e => { if (e.pointerId !== sid) return; sid = null; input.x = input.y = 0; stickEl.style.display = 'none'; knob.style.transform = ''; };
zone.addEventListener('pointerup', endS); zone.addEventListener('pointercancel', endS);
const bB = $('bBoost'), bF = $('bFire');
bB.addEventListener('pointerdown', e => { try { bB.setPointerCapture(e.pointerId); } catch (x) { } input.boost = true; bB.classList.add('on'); e.preventDefault(); }); const bUp = () => { input.boost = false; bB.classList.remove('on'); }; bB.addEventListener('pointerup', bUp); bB.addEventListener('pointercancel', bUp); 
let fireHeld = false, holdT = 0; bF.addEventListener('pointerdown', e => { try { bF.setPointerCapture(e.pointerId); } catch (x) { } fireHeld = true; input.fire = true; e.preventDefault(); }); const fUp = () => { fireHeld = false; holdT = 0; }; bF.addEventListener('pointerup', fUp); bF.addEventListener('pointercancel', fUp);
const bD = $('bDash');
addEventListener('contextmenu', e => e.preventDefault());

function toast(t) { const m = $('msg'); m.textContent = t; m.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => m.style.opacity = 0, 1400); }
function hud() { const qe = $('quest'); if (qe) qe.textContent = QS[quest]; $('sScore').textContent = 'النقاط ' + st.score; $('sRing').textContent = `الحلقات ${ringsDone}/${NR}`; $('sFoe').textContent = `اكتشافات ${disc}/${POIS.length}`; }

// ---------- audio (procedural, offline) ----------
let AC = null, windG, windF, droneG, seaG, battle = false;
let master, musicBus, muted = false;
function audioInit() {
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = muted ? 0 : .9;
    const irLen = AC.sampleRate * 2.8, ir = AC.createBuffer(2, irLen, AC.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6); }
    const conv = AC.createConvolver(); conv.buffer = ir; const wet = AC.createGain(); wet.gain.value = .6; conv.connect(wet).connect(master); master.connect(AC.destination);
    musicBus = AC.createGain(); musicBus.gain.value = 1; musicBus.connect(master); musicBus.connect(conv);
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; windF = AC.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 400; windF.Q.value = .6; windG = AC.createGain(); windG.gain.value = .02; src.connect(windF).connect(windG).connect(master); src.start();
    { const ns2 = AC.createBufferSource(); ns2.buffer = buf; ns2.loop = true; const sf = AC.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 520; seaG = AC.createGain(); seaG.gain.value = 0; const sl = AC.createOscillator(), slg = AC.createGain(); sl.frequency.value = .11; slg.gain.value = .015; sl.connect(slg).connect(seaG.gain); ns2.connect(sf).connect(seaG).connect(master); ns2.start(); sl.start(); }
    [73.4, 110, 146.8, 220].forEach((f, i) => { const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = AC.createGain(); g.gain.value = .035 / (i * .5 + 1); const l = AC.createOscillator(); l.frequency.value = .05 + i * .03; const lg = AC.createGain(); lg.gain.value = .015; l.connect(lg).connect(g.gain); o.connect(g).connect(musicBus); o.start(); l.start(); });
    let bar = 0, nextBar = AC.currentTime + .8;
    // hirajoshi in D: D E F A Bb. Chords are open fifths/sus so every note sits in the scale.
    const CHK = [[73.42, 110, 164.81, 246.94, 369.99], [82.41, 123.47, 164.81, 246.94, 329.63], [65.41, 98, 146.83, 220, 293.66], [73.42, 110, 146.83, 220, 293.66]], pat0 = c => [0, 2, 4, 3, 4, 2, 1, 2];
    const CH = [[73.42, 110, 146.83, 220, 293.66], [58.27, 87.31, 116.54, 174.61, 233.08], [87.31, 130.81, 174.61, 261.63, 349.23], [55, 82.41, 110, 164.81, 220]];
    const ARP = [[0, 2, 4, 3, 4, 2, 1, 2], [0, 3, 4, 2, 4, 3, 2, 1], [1, 2, 4, 2, 3, 4, 3, 2], [0, 1, 3, 4, 3, 2, 3, 1]];
    setInterval(() => {
      if (!AC) return; const now = AC.currentTime;
      while (nextBar < now + 1.2) {
        const t0 = nextBar, ci = bar % 4; let ch = CH[ci]; const BL = 7.2, wanted = st.wanted > 0 || battle, fighting = wanted || st.mode === 'walk' && attackT > 0;
        const kg = Math.hypot(st.x - 120, st.z - 1500) < 240; if (kg) ch = CHK[ci];
        pad(t0, ch, BL);
        if (kg || bar % 2 === 0) lead(t0 + .3, ch, BL, kg); if (kg) for (let k = 0; k < 8; k += 2) bell(t0 + k * BL / 8, ch[pat0(ci)[k] % 5] * 4);
        const pat = ARP[ci], step = BL / 8;
        for (let k = 0; k < 8; k++) if (Math.random() < (wanted ? .95 : .8)) koto(t0 + k * step + (Math.random() - .5) * .02, ch[pat[k] % 5] * (k % 4 === 3 ? 2 : 2) * (Math.random() < .15 ? 2 : 1));
        if (bar % 2 === 0 && !wanted) flute(t0 + 1.2, ch[[4, 3, 2][Math.floor(Math.random() * 3)]] * 2);
        if (bar % 4 === 3) bell(t0 + 3.4, ch[4] * 4);
        if (wanted) { const n = 8; for (let k = 0; k < n; k++) if (k % 2 === 0 || st.wanted > 2) taiko(t0 + k * BL / n, k % 4 === 0 ? .5 : .25); }
        else if (bar % 2 === 1) taiko(t0, .18);
        bar++; nextBar += BL;
      }
    }, 300);
  } catch (e) { AC = null; }
}
function koto(t, f) {
  const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(), lp = AC.createBiquadFilter(), pan = AC.createStereoPanner ? AC.createStereoPanner() : null;
  o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.005; lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 7, t); lp.frequency.exponentialRampToValueAtTime(f * 1.3, t + .5); lp.Q.value = 1.2;
  const g2 = AC.createGain(); g2.gain.value = .3; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + 2.2);
  o.connect(lp).connect(g); o2.connect(g2).connect(g); if (pan) { pan.pan.value = Math.random() * 1.2 - .6; g.connect(pan).connect(musicBus); } else g.connect(musicBus); o.start(t); o2.start(t); o.stop(t + 2.4); o2.stop(t + 2.4);
}
function pad(t, fs, dur) {
  for (const f of fs) for (const dt of [-3, 3]) { const o = AC.createOscillator(), g = AC.createGain(), lp = AC.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; lp.type = 'lowpass'; lp.frequency.value = 650;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.016, t + dur * .45); g.gain.linearRampToValueAtTime(0, t + dur + 2); o.connect(lp).connect(g).connect(musicBus); o.start(t); o.stop(t + dur + 2.2); }
}
function taiko(t, v) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + .25); g.gain.setValueAtTime(v * .55, t); g.gain.exponentialRampToValueAtTime(.001, t + .6); o.connect(g).connect(musicBus); o.start(t); o.stop(t + .7);
}
const MOT = [[4, 3, 4, 2], [2, 4, 3, 4], [3, 2, 1, 2], [4, 4, 3, 1], [1, 3, 4, 3]];
function voice(t, f, dur, vol) {
  const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(), lp = AC.createBiquadFilter(), l = AC.createOscillator(), lg = AC.createGain(); o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2; lp.type = 'lowpass'; lp.frequency.value = 2400;
  l.frequency.value = 5.4; lg.gain.value = f * .005; l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); const g2 = AC.createGain(); g2.gain.value = .25;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .12); g.gain.linearRampToValueAtTime(vol * .7, t + dur * .6); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(lp).connect(g); o2.connect(g2).connect(lp); g.connect(musicBus); o.start(t); o2.start(t); l.start(t); o.stop(t + dur + .1); o2.stop(t + dur + .1); l.stop(t + dur + .1);
}
function lead(t, ch, BL, kg) { const m = MOT[Math.floor(Math.random() * MOT.length)], step = BL / 4; for (let k = 0; k < 4; k++) if (Math.random() < .85) voice(t + k * step, ch[m[k]] * (kg ? 4 : 2), step * 1.5, kg ? .05 : .045); }
function bell(t, f) {
  for (const [m, a] of [[1, .05], [2.76, .025], [5.4, .012]]) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .005); g.gain.exponentialRampToValueAtTime(.0004, t + 4); o.connect(g).connect(musicBus); o.start(t); o.stop(t + 4.2); }
}
function noiseBuf(d) { const b = AC.createBuffer(1, AC.sampleRate * d, AC.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; return b; }
function swish() { if (!AC) return; const t = AC.currentTime, n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); n.buffer = noiseBuf(.4); f.type = 'bandpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(5200, t + .16); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .05); g.gain.exponentialRampToValueAtTime(.001, t + .26); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + .4); }
function thud() { if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), n = AC.createBufferSource(), nf = AC.createBiquadFilter(), ng = AC.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + .18); g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(master); o.start(t); o.stop(t + .3);
  n.buffer = noiseBuf(.2); nf.type = 'lowpass'; nf.frequency.value = 1400; ng.gain.setValueAtTime(.25, t); ng.gain.exponentialRampToValueAtTime(.001, t + .12); n.connect(nf).connect(ng).connect(master); n.start(t); n.stop(t + .2); }
function clash() { if (!AC) return; const t = AC.currentTime; for (const [m, a] of [[1, .12], [2.32, .09], [3.87, .07], [5.41, .05], [7.9, .03]]) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = 1180 * m; g.gain.setValueAtTime(a * .5, t); g.gain.exponentialRampToValueAtTime(.0005, t + .5 + Math.random() * .2); const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; o.connect(hp).connect(g).connect(master); o.start(t); o.stop(t + .8); }
  const n = AC.createBufferSource(), ng = AC.createGain(), nf = AC.createBiquadFilter(); n.buffer = noiseBuf(.15); nf.type = 'highpass'; nf.frequency.value = 3000; ng.gain.setValueAtTime(.3, t); ng.gain.exponentialRampToValueAtTime(.001, t + .1); n.connect(nf).connect(ng).connect(master); n.start(t); n.stop(t + .15); }
function petalChime() { if (!AC) return; const t = AC.currentTime; [8, 7, 6, 4, 3, 2].forEach((k, i) => { const f = HJ[k] * 2, o = AC.createOscillator(), g = AC.createGain(), tt = t + i * .07; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(.09, tt + .01); g.gain.exponentialRampToValueAtTime(.0005, tt + 1.4); o.connect(g).connect(musicBus); o.start(tt); o.stop(tt + 1.5); }); }
function flute(t, f) {
  const o = AC.createOscillator(), g = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .5);
  l.frequency.value = 5; lg.gain.value = f * .008; l.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .9); g.gain.linearRampToValueAtTime(.07, t + 3.2); g.gain.linearRampToValueAtTime(0, t + 5);
  const nb = AC.createBufferSource(), nbuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), nd = nbuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; nb.buffer = nbuf; nb.loop = true;
  const bf = AC.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 2; const ng = AC.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(.03, t + .9); ng.gain.linearRampToValueAtTime(0, t + 5);
  nb.connect(bf).connect(ng).connect(musicBus); o.connect(g).connect(musicBus); o.start(t); l.start(t); nb.start(t); o.stop(t + 5.2); l.stop(t + 5.2); nb.stop(t + 5.2);
}
function sfx(f0, f1, dur, vol, type = 'sine') { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, AC.currentTime); o.frequency.exponentialRampToValueAtTime(f1, AC.currentTime + dur); g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + dur); o.connect(g).connect(master || AC.destination); o.start(); o.stop(AC.currentTime + dur); }

// ---------- loop ----------
const fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let fpsAcc = 0, fpsN = 0, last = performance.now(), fireTimer = 0, fireAcc = 0;
const HJ = [293.66, 329.63, 349.23, 440, 466.16, 587.33, 659.25, 698.46, 880, 932.33];
function petalGust() {
  for (let i = 0; i < 100; i++) { const a = Math.random() * 6.28, sp = 5 + Math.random() * 14, rr = 2.2 + Math.random() * 3.4; emit(st.x + Math.cos(a) * rr + fwd.x * 2.5, st.y + (Math.random() - .2) * 3.6, st.z + Math.sin(a) * rr + fwd.z * 2.5, Math.cos(a) * sp + fwd.x * st.speed * .6, (Math.random() - .2) * 8, Math.sin(a) * sp + fwd.z * st.speed * .6, 2.5 + Math.random() * 2.5, .85 + Math.random() * 1.0, 1); }
  st.score += 5; if (AC) [0, 2, 4, 6].forEach((k, i) => setTimeout(() => sfx(HJ[k + 3], HJ[k + 3] * .998, 1.6, .1, 'sine'), i * 120)); toast('نسمة بتلات');
}
function fireBall() {
  const s = new THREE.Sprite(ballMat); s.scale.set(7, 7, 1); s.position.set(st.x, st.y - 1, st.z); scene.add(s);
  const v = fwd.clone().multiplyScalar(st.speed + 130); v.y -= 18; balls.push({ s, v, t: 0 }); sfx(300, 60, .35, .25, 'sawtooth');
}
function explode(p) {
  for (let i = 0; i < 160; i++) { const a = Math.random() * 6.28, u = Math.random() * 1.2, sp = 6 + Math.random() * 26; emit(p.x, p.y + 1, p.z, Math.cos(a) * sp * (1 - u * .3), 6 + u * sp * .9, Math.sin(a) * sp, .8 + Math.random() * 1.2, 5 + Math.random() * 9); }
  const sm = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); sm.position.set(p.x, p.y + .5, p.z); scene.add(sm); shocks.push({ m: sm, t: 0 });
  let k = 0; const rr = 26 * 26;
  for (let i = 0; i < army.count; i++) if (alive[i]) { const dx = armyPos[i][0] - p.x, dz = armyPos[i][1] - p.z; if (dx * dx + dz * dz < rr) { alive[i] = 0; M.makeScale(0, 0, 0); army.setMatrixAt(i, M); k++; } }
  if (k) { army.instanceMatrix.needsUpdate = true; st.kills += k; st.score += k * 2; if (k > 20) toast('ضربة قوية! ' + k); }
  blast(p, 16); sfx(110, 28, .9, .6);
}
// ======== ground mode, NPCs, combat, wanted ========
const GRID = new Map(); const gk = (a, b) => a * 7919 + b;
for (const o of OBST) { const [x, z, hw, hd] = o; for (let a = Math.floor((x - hw) / 16); a <= Math.floor((x + hw) / 16); a++) for (let b = Math.floor((z - hd) / 16); b <= Math.floor((z + hd) / 16); b++) { const k = gk(a, b); (GRID.get(k) || GRID.set(k, []).get(k)).push(o); } }
const cres = [0, 0];
function camClear(tx, tz, r) { const hx = st.x, hz = st.z; for (let k = 8; k >= 1; k--) { const t = k / 8, x = hx + (tx - hx) * t, z = hz + (tz - hz) * t; const c = collide(x, z, r); if (c[0] === x && c[1] === z) return k === 8 ? 1 : Math.max(.2, t); } return .2; }
function collide(x, z, r) {
  for (let it = 0; it < 2; it++) for (let a = Math.floor((x - r) / 16); a <= Math.floor((x + r) / 16); a++) for (let b = Math.floor((z - r) / 16); b <= Math.floor((z + r) / 16); b++) { const l = GRID.get(gk(a, b)); if (!l) continue; for (const [ox, oz, hw, hd] of l) { const dx = x - ox, dz = z - oz, px = hw + r - Math.abs(dx), pz = hd + r - Math.abs(dz); if (px > 0 && pz > 0) { if (px < pz) x += dx < 0 ? -px : px; else z += dz < 0 ? -pz : pz; } } }
  cres[0] = x; cres[1] = z; return cres;
}
const NPCN = armyPos.length, npcSp = new Float32Array(NPCN), npcPh = new Float32Array(NPCN), npcBY = new Float32Array(NPCN), npcSY = new Float32Array(NPCN), npcTalk = new Uint8Array(NPCN);
for (let i = 0; i < NPCN; i++) { npcSp[i] = .05 + R() * .12; npcPh[i] = R() * 6.28; npcBY[i] = height(armyPos[i][0], armyPos[i][1]); npcSY[i] = .9 + R() * .3; }
// ===== families: every NPC belongs to a neighbourhood family with fixed names, roles, looks and personality =====
const SURN = ['هاياشي', 'ساتو', 'ناكامورا', 'تاناكا', 'ياماموتو', 'كوباياشي', 'ساساكي', 'موري', 'أوكادا', 'فوجيتا', 'إيشيدا', 'كاميدا', 'هوندا', 'سوزوكي', 'ميازاكي', 'ماتسودا'];
const MALE = ['هيروشي', 'كينجي', 'تارو', 'ريو', 'أكيرا', 'سورا', 'ناؤكي', 'دايسوكي', 'كازو', 'شين', 'يوتا', 'هارو'];
const FEM = ['ساكورا', 'يوكي', 'هانا', 'ميكو', 'إيمي', 'أيومي', 'نانا', 'ريكو', 'ميساكي', 'تومومي', 'كاورو', 'سيرا'];
const JOBS = [['تاجر أرز', 'تاجرة أرز'], ['فلّاح', 'فلّاحة'], ['معلّم', 'معلّمة'], ['حدّاد', 'خبّازة'], ['راهب المعبد', 'راهبة المعبد'], ['صيّاد', 'بائعة سمك']];
const TRAIT = ['بحب النكتة وأضحّك الناس', 'بحب الهدوء وشرب الشاي', 'بحب أسمع عن السفر والبحر', 'بحترم القانون جدًا', 'بحب أدعو الغرباء للأكل', 'خايف من القراصنة على الميناء'];
const FREL = ['الأب', 'الأم', 'الابن', 'الابنة', 'الجد', 'الجدة'];
const FAMN = SURN.length, famCell = (x, z) => { const a = Math.floor(x / 45), b = Math.floor(z / 45); return Math.abs((a * 73856093) ^ (b * 19349663)) % FAMN; };
const FAM = []; for (let f = 0; f < FAMN; f++) { const m = n => MALE[(f * 5 + n * 3) % MALE.length], w = n => FEM[(f * 7 + n * 5 + 1) % FEM.length]; FAM.push({ s: SURN[f], names: [m(0), w(0), m(1), w(1), m(2), w(2)], job: f % 6, trait: (f * 3 + 1) % 6, met: new Set() }); }
const npcW = new Float32Array(NPCN).fill(1), npcFam = new Uint8Array(NPCN), npcRole = new Uint8Array(NPCN);
{ const FK = [0xe86a8a, 0x4a62b8, 0xd8483a, 0x6fae8a, 0xe8b84a, 0x2a3a78, 0xf0e6d0, 0x9a6ab8];
  for (let i = 0; i < NPCN; i++) {
    const f = famCell(armyPos[i][0], armyPos[i][1]); npcFam[i] = f; const r = Math.abs((i * 2654435761) >>> 0) % 6; npcRole[i] = r;
    const sc = r === 2 || r === 3 ? .66 : r >= 4 ? .92 : 1; npcW[i] = sc; npcSY[i] *= sc * (r < 2 ? 1.04 : 1);
    cc.setHex(FK[f % 8]).multiplyScalar(r === 1 || r === 3 ? 1.12 : r >= 4 ? .8 : 1); army.setColorAt(i, cc);
    hats.setColorAt(i, cc.setHex(r >= 4 ? 0xd0d0d0 : r === 2 || r === 3 ? SASH[f % 5] : HATC[f % 6]));
    sashes.setColorAt(i, cc.setHex(SASH[(f + (r === 1 ? 2 : 0)) % 5]));
    heads.setColorAt(i, cc.setHex(SKIN[(f + (r >= 4 ? 1 : 0)) % 4]));
  }
  for (const m of [army, hats, sashes, heads]) m.instanceColor.needsUpdate = true; }
// ===== faces: eyes, brows, nose, mouth, hair and chin per person (mid/high quality only) =====
const HAIRC = [0x15110f, 0x2a1a10, 0x3a2418, 0x5a3220, 0x1c1c26], FACEK = new THREE.Color();
const faceGeo = (() => { const P = [], Nn = []; const quad = (w, h, x, y, z) => { const a = [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(a[k][0], a[k][1], z); Nn.push(0, 0, 1); } };
  quad(.028, .03, -.085, 1.80, .27); quad(.028, .03, .085, 1.80, .27);       // eyes
  quad(.05, .012, -.085, 1.86, .27); quad(.05, .012, .085, 1.86, .27);       // brows
  quad(.014, .03, 0, 1.745, .275);                                           // nose
  quad(.045, .012, 0, 1.69, .27);                                            // mouth
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); return g; })();
const hairGeo = new THREE.SphereGeometry(.285, 5, 3, Math.PI / 2 + .9, Math.PI * 2 - 1.8, 0, Math.PI * .62); hairGeo.translate(0, 1.79, -.015);
const faceM = new THREE.InstancedMesh(faceGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), armyPos.length), hairM = new THREE.InstancedMesh(hairGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), armyPos.length);
for (const m of [faceM, hairM]) { m.instanceMatrix = army.instanceMatrix; m.frustumCulled = false; m.count = armyPos.length; m.material.onBeforeCompile = army.material.onBeforeCompile; scene.add(m); }
for (let i = 0; i < NPCN; i++) {
  const f = npcFam[i], r = npcRole[i], rnd = ((i * 2246822519) >>> 0) % 100;
  const hc = r >= 4 ? (r === 4 ? 0xd8d8dc : 0xbdbdc4) : HAIRC[(f + (rnd > 70 ? 1 : 0) + (rnd > 92 ? 2 : 0)) % 5];
  hairM.setColorAt(i, cc.setHex(hc));
  faceM.setColorAt(i, cc.setHex(SKIN[(f + (r >= 4 ? 1 : 0)) % 4]).multiplyScalar(r >= 4 ? .3 : .22 + (f % 3) * .04));
}
faceM.instanceColor.needsUpdate = hairM.instanceColor.needsUpdate = true;
const faceMs = [faceM, hairM];
const NAMES = ['هيروشي', 'ساكورا', 'كينجي', 'يوكي', 'تارو', 'هانا', 'ريو', 'أكيرا', 'ميكو', 'سورا', 'ناؤكي', 'إيمي'];
const ROLES = ['تاجر أرز', 'فلاحة', 'معلّم', 'طفل', 'راهبة المعبد', 'صياد'];
const LINES = [['الأرز طازج النهارده يا مسافر، اتفضل شاي أخضر.', 'السوق بيحلو أكتر عند الغروب.', 'سمعت إن الكرز هيزهر بدري السنة دي.'], ['الحقول فاضية من الهم، بس مليانة خير.', 'مفيش أحلى من الغروب فوق الأرز.', 'الطقس رايق، يوم هادي ولله الحمد.'], ['السيف الحقيقي هو الصبر، مش الحديد.', 'تأمل لحظة قبل ما تخطو.', 'القلعة بتتشاف أحلى من فوق، مش كده؟'], ['إنت كنت بتطير! علمني!', 'بتلات الكرز بتجيب الحظ.', 'أنا بحب الفوانيس أكتر من أي حاجة.'], ['التأمل بيبدأ بنَفَس واحد.', 'المعبد مفتوح لأي حد بقلب هادي.', 'اسمع صوت الريح، بتقول إيه؟'], ['النهر هادي النهارده والسمك كتير.', 'الصيد صبر، زي الحياة.', 'من الجسر تشوف أحلى لون للمية.']];
const ANGRY = ['حرس! حد يستنجد بالحرس!', 'ابعد عني، إنت مطلوب!', 'ليه عملت كده؟!'];
const talked = new Set(); let talkIdx = 0, dlgT = 0, curNpc = -1, nearNpc = -1, attackT = 0, hurtT = 0, gameFrame = 0, wantedCool = 0, spawnT = 0;
function npcAt(i, t) { const d = Math.sin(t * npcSp[i] + npcPh[i]) * armyPos[i][3]; return armyPos[i][2] ? [armyPos[i][0], armyPos[i][1] + d] : [armyPos[i][0] + d, armyPos[i][1]]; }
function writeNPC() {
  const a = army.instanceMatrix.array, t = st.t;
  for (let i = 0; i < army.count; i++) { const o = i * 16, al = alive[i], d = Math.sin(t * npcSp[i] + npcPh[i]) * armyPos[i][3]; const vv = Math.cos(t * npcSp[i] + npcPh[i]) * armyPos[i][3] * npcSp[i], vx = armyPos[i][2] ? 0 : vv, vz = armyPos[i][2] ? vv : 0, yw = Math.atan2(vx, vz || 1e-6) , cy = Math.cos(yw) * al * npcW[i], sy = Math.sin(yw) * al * npcW[i]; a[o] = cy; a[o + 2] = -sy; a[o + 8] = sy; a[o + 10] = cy; a[o + 5] = al * npcSY[i]; a[o + 12] = armyPos[i][0] + (armyPos[i][2] ? 0 : d); a[o + 13] = npcBY[i] + Math.abs(Math.sin(t * 5.5 * npcSp[i] + i)) * .34 + (npcPanic[i] > 0 ? Math.abs(Math.sin(t * 13 + i)) * .8 : 0); a[o + 14] = armyPos[i][1] + (armyPos[i][2] ? d : 0); a[o + 15] = 1; }
  army.instanceMatrix.needsUpdate = true;
}
{ const a = army.instanceMatrix.array; for (let i = 0; i < NPCN; i++) { const o = i * 16; a[o + 1] = a[o + 2] = a[o + 3] = a[o + 4] = a[o + 6] = a[o + 7] = a[o + 8] = a[o + 9] = a[o + 11] = 0; } writeNPC(); }
// guards
function mergeCol(list) { const pos = [], nor = [], col = []; const c = new THREE.Color(); for (const [g0, hex] of list) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.setHex(hex); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return m; }
const guardGeo = mergeCol([[new THREE.ConeGeometry(.62, 1.7, 7, 1, true).translate(0, .85, 0), 0x1c2340], [new THREE.BoxGeometry(1.3, .2, .7).translate(0, 1.5, 0), 0x8a2a2a], [new THREE.SphereGeometry(.27, 6, 5).translate(0, 1.85, 0), 0xe8b08a], [new THREE.ConeGeometry(.5, .45, 8).translate(0, 2.18, 0), 0x20202c], [new THREE.BoxGeometry(.8, .06, .06).translate(0, 2.35, -.05), 0xe0b050], [new THREE.BoxGeometry(.07, .07, 1.5).translate(.55, 1.0, -.45), 0xd0d0d8]]);
const NG = 14, gM = new THREE.InstancedMesh(guardGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), NG); gM.frustumCulled = false; gM.count = 0; gM.castShadow = true; scene.add(gM);
const G = []; // {x,z,hp,cool}
const slash = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.4, 20, 1, 0.3, 2.6), new THREE.MeshBasicMaterial({ color: 0xffd9ec, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); slash.rotation.x = -Math.PI / 2; scene.add(slash);
function burst(x, y, z, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 2 + Math.random() * 7; emit(x, y, z, Math.cos(a) * sp, 2 + Math.random() * 5, Math.sin(a) * sp, 1 + Math.random() * 1.2, 1.4 + Math.random() * 1.8, 1); } }
// ---- destructible buildings
for (const B of BL) OBST[B.o].B = B;
const BA = [], NBLD = 64, bld = new THREE.InstancedMesh(armyGeo, new THREE.MeshLambertMaterial({ color: 0xb8742a }), NBLD), bldH = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xe8b08a }), NBLD);
bld.frustumCulled = bldH.frustumCulled = false; bld.count = bldH.count = 0; scene.add(bld, bldH);
const dp = new THREE.Vector3(), dq = new THREE.Quaternion(), ds = new THREE.Vector3(), dm = new THREE.Matrix4(); const dirty = new Set();
function setF(B, f, shake) { for (const [mesh, idx, m0] of B.parts) { m0.decompose(dp, dq, ds); dp.y = B.gy + (dp.y - B.gy) * f; ds.y *= f; if (shake) { dp.x += (Math.random() - .5) * shake; dp.z += (Math.random() - .5) * shake; } dm.compose(dp, dq, ds); mesh.setMatrixAt(idx, dm); dirty.add(mesh); } }
function winShow(B, on) { const a = winG.attributes.position.array; for (let k = B.w0; k < B.w1; k++) a[k * 3 + 1] += on ? 1000 : -1000; winG.attributes.position.needsUpdate = true; }
function rumble() { if (!AC) return; const t = AC.currentTime, n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); n.buffer = noiseBuf(1.6); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.4); g.gain.setValueAtTime(.0, t); g.gain.linearRampToValueAtTime(.45, t + .08); g.gain.exponentialRampToValueAtTime(.001, t + 1.5); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + 1.6); }
let nCollapsed = 0;
function panic(x, z, r) { for (let i = 0; i < army.count; i++) if (alive[i]) { const p = npcAt(i, st.t), dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < r * r) npcPanic[i] = 5 + Math.random() * 2; } }
function collapse(B, quiet) {
  if (B.s !== 0) return false; panic(B.px, B.pz, 28); B.s = 1; B.t = 0; B.wait = 28 + Math.random() * 14; nCollapsed++; const o = OBST[B.o]; B.ob = [o[2], o[3]]; o[2] = o[3] = 0; winShow(B, false);
  for (let i = 0; i < 34; i++) { const a = Math.random() * 6.28, sp = 2 + Math.random() * 7; emit(B.px + (Math.random() - .5) * B.w, B.gy + 1 + Math.random() * B.h, B.pz + (Math.random() - .5) * B.d, Math.cos(a) * sp, 1 + Math.random() * 5, Math.sin(a) * sp, 1.6 + Math.random() * 1.4, 5 + Math.random() * 7, 2); }
  if (!quiet) rumble(); BA.push(B); return true;
}
function hitBuildings(fx, fz, reach) { let n = 0; for (const B of BL) { if (B.s) continue; if (Math.abs(fx - B.px) < B.w / 2 + reach && Math.abs(fz - B.pz) < B.d / 2 + reach) { n++; B.hp--; setF(B, 1, .5); for (let i = 0; i < 8; i++) emit(B.px + (Math.random() - .5) * B.w, B.gy + 1 + Math.random() * 3, B.pz + B.d / 2, (Math.random() - .5) * 4, 2 + Math.random() * 3, (Math.random() - .5) * 4, .9, 3 + Math.random() * 3, 2); if (B.hp <= 0) { collapse(B); n += 10; } } } return n; }
function blast(p, r) { for (const B of BL) if (!B.s && Math.hypot(B.px - p.x, B.pz - p.z) < r && p.y < B.gy + B.h + 14) collapse(B, true); }
function collapseS(T) {
  if (T.s) return; T.s = 1; T.t = 0; T.o[2] = T.o[3] = 0; panic(T.x, T.z, 60); rumble(); thud(); if (AC) taiko(AC.currentTime, .9);
  for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, sp = 3 + Math.random() * 9; emit(T.x + (Math.random() - .5) * T.hw * 2, T.y0 + Math.random() * T.h * .7, T.z + (Math.random() - .5) * T.hd * 2, Math.cos(a) * sp, 2 + Math.random() * 6, Math.sin(a) * sp, 2 + Math.random() * 2, 8 + Math.random() * 10, 2); }
  st.score += 40; toast('🏯 انهار المعلم! الناس هيبنوه تاني'); if (st.mode === 'walk') addWanted(1, 300);
}
function hitStr(fx, fz, reach, dmg) { for (const T of STR) if (!T.s && Math.abs(fx - T.x) < T.hw + reach && Math.abs(fz - T.z) < T.hd + reach) { T.hp -= dmg; for (let i = 0; i < 10; i++) emit(fx, T.y0 + 2 + Math.random() * 4, fz, (Math.random() - .5) * 5, 2 + Math.random() * 3, (Math.random() - .5) * 5, 1, 4 + Math.random() * 3, 2); if (T.hp <= 0) { collapseS(T); return 2; } return 1; } return 0; }
function stepBuildings(dt) {
  for (let i = BA.length - 1; i >= 0; i--) {
    const B = BA[i]; B.t += dt;
    if (B.s === 1) { const k = Math.min(B.t / 1.6, 1); setF(B, 1 - .9 * k * k, (1 - k) * .6); if (k >= 1) { B.s = 2; B.t = 0; setF(B, .1, 0); } }
    else if (B.s === 2) { if (B.t > B.wait) { B.s = 3; B.t = 0; } }
    else if (B.s === 3) { const k = Math.min(B.t / 12, 1); setF(B, .1 + .9 * k, 0); if (Math.random() < dt * 6) emit(B.px + (Math.random() - .5) * B.w, B.gy + .1 + B.h * k, B.pz + (Math.random() - .5) * B.d, 0, 1.5, 0, 1, 3, 2); if (k >= 1) { B.s = 0; B.t = 0; B.hp = 2; setF(B, 1, 0); const o = OBST[B.o]; o[2] = B.ob[0]; o[3] = B.ob[1]; winShow(B, true); nCollapsed--; BA.splice(i, 1); } }
  }
  if (dirty.size) { for (const m of dirty) m.instanceMatrix.needsUpdate = true; dirty.clear(); }
  for (let k = 0; k < NPCN; k++) if (npcPanic[k] > 0) npcPanic[k] -= dt;
  for (const T of STR) {
    if (!T.s) continue; T.t += dt;
    if (T.s === 1) { const k = Math.min(T.t / 3, 1), f = 1 - .92 * k * k; T.g.scale.y = f; T.g.position.set(T.x + (Math.random() - .5) * (1 - k) * .9, T.y0 * (1 - f), T.z); if (Math.random() < dt * 20) emit(T.x + (Math.random() - .5) * T.hw * 2, T.y0 + Math.random() * T.h * f, T.z + (Math.random() - .5) * T.hd * 2, (Math.random() - .5) * 8, 2 + Math.random() * 5, (Math.random() - .5) * 8, 2, 8 + Math.random() * 8, 2); if (k >= 1) { T.s = 2; T.t = 0; } }
    else if (T.s === 2) { if (T.t > 70) { T.s = 3; T.t = 0; } }
    else { const k = Math.min(T.t / 26, 1), f = .08 + .92 * k; T.g.scale.y = f; T.g.position.set(T.x, T.y0 * (1 - f), T.z); if (k >= 1) { T.s = 0; T.hp = T.hp0; T.g.scale.y = 1; T.g.position.set(T.x, 0, T.z); T.o[2] = T.ob[0]; T.o[3] = T.ob[1]; toast('🔨 أعاد الناس بناء المعلم'); } }
  }
  // builders walk in from afar and hammer
  let j = 0; const put = (tx, tz, ph, k) => { if (j >= NBLD) return; const x = lerp(tx + Math.cos(ph) * 40, tx, k), z = lerp(tz + Math.sin(ph) * 40, tz, k), hh = height(x, z) + (k >= 1 ? Math.abs(Math.sin(st.t * 7 + ph)) * .25 : Math.abs(Math.sin(st.t * 9 + ph)) * .12); dq.identity(); dm.compose(dp.set(x, hh, z), dq, ds.set(1, 1, 1)); bld.setMatrixAt(j, dm); bldH.setMatrixAt(j, dm); j++; };
  for (const B of BA) { if (B.s < 2) continue; const k = B.s === 2 ? Math.min(1, B.t / 10) : 1; for (let q = 0; q < 2; q++) put(B.px + (q ? 1.4 : -1.4), B.pz + B.d / 2 + 1.3, B.px * .7 + q * 2.3, k); }
  for (const T of STR) { if (T.s < 2) continue; const k = T.s === 2 ? Math.min(1, T.t / 14) : 1; for (let q = 0; q < 6; q++) put(T.x + Math.cos(q * 1.05) * (Math.max(T.hw, T.hd) + 3), T.z + Math.sin(q * 1.05) * (Math.max(T.hw, T.hd) + 3), q * 1.9 + T.x, k); }
  bld.count = bldH.count = j;
  bld.instanceMatrix.needsUpdate = bldH.instanceMatrix.needsUpdate = true;
}
// ---- ship, port, quest
const shipG = mergeCol([[(() => { const g = new THREE.BoxGeometry(5, 2.2, 15); g.translate(0, 1.1, 0); return g; })(), 0x6a4430], [(() => { const g = new THREE.ConeGeometry(2.5, 5, 4); g.rotateX(-Math.PI / 2); g.rotateZ(Math.PI / 4); g.scale(1, .44, 1); g.translate(0, 1.1, -10); return g; })(), 0x6a4430], [(() => { const g = new THREE.BoxGeometry(.35, 17, .35); g.translate(0, 10, -1); return g; })(), 0x3a2a22], [(() => { const g = new THREE.BoxGeometry(.2, 11, 8); g.translate(0, 11, -1.4); return g; })(), 0xf6e8d2], [(() => { const g = new THREE.BoxGeometry(.2, 7, 5); g.translate(0, 8.5, 4.6); return g; })(), 0xe8c8a0], [(() => { const g = new THREE.BoxGeometry(.2, 1.6, 2.6); g.translate(0, 19.4, -1.9); return g; })(), 0xc43a2e], [(() => { const g = new THREE.BoxGeometry(5.4, .3, 15.4); g.translate(0, 2.2, 0); return g; })(), 0xb88a52]]);
const shipM = new THREE.Mesh(shipG, new THREE.MeshLambertMaterial({ vertexColors: true })); shipM.castShadow = true; scene.add(shipM);
const ship = { x: 160, z: 1060, yaw: Math.PI }; let sailing = false, sailSp = 0;
{ // wooden dock on the causeway edge
  const dk = new THREE.Mesh(new THREE.BoxGeometry(14, .6, 6), new THREE.MeshLambertMaterial({ color: 0x8a6a48 })); dk.position.set(146, 1.9, 1060); scene.add(dk);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(.4, 5, .4), new THREE.MeshLambertMaterial({ color: 0x3a2a22 })); lamp.position.set(152, 4.5, 1057); scene.add(lamp);
  const lt = new THREE.Mesh(new THREE.SphereGeometry(.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc860 })); lt.position.set(152, 7.2, 1057); scene.add(lt);
}
function shipUpdate() { const by = SEA_Y + Math.sin(st.t * 1.3) * .2; shipM.position.set(ship.x, by, ship.z); shipM.rotation.set(Math.sin(st.t * 1.1) * .02, ship.yaw, Math.sin(st.t * .9) * .03); }
function sailMove(ix, iy, boost, dt) {
  st.yaw -= ix * .9 * dt; fwd.set(-Math.sin(st.yaw), 0, -Math.cos(st.yaw));
  const tgt = iy > 0 ? (boost ? 22 : 12) : iy < 0 ? -4 : 0; sailSp = lerp(sailSp, tgt, 1 - Math.exp(-1.2 * dt));
  const nx = st.x + fwd.x * sailSp * dt, nz = st.z + fwd.z * sailSp * dt; if (height(nx, nz) < -2.4 && Math.abs(nx) < 1750 && Math.abs(nz) < 1750) { st.x = nx; st.z = nz; } else sailSp *= .3;
  ship.x = st.x; ship.z = st.z; ship.yaw = st.yaw; shipUpdate(); st.y = SEA_Y + 2.4 + Math.sin(st.t * 1.3) * .2; st.speed = Math.abs(sailSp); st.boost = 0; st.pitch = 0; st.roll = 0;
  hero.position.set(st.x, st.y + 1.2, st.z); hero.rotation.set(0, st.yaw, 0);
  if (Math.random() < dt * 30) emit(st.x - fwd.x * 7 + (Math.random() - .5) * 4, SEA_Y + .3, st.z - fwd.z * 7 + (Math.random() - .5) * 4, 0, 1, 0, 1.2, 4, 2);
}
function shipToggle() {
  if (st.mode !== 'walk') return;
  if (!sailing) { if (Math.hypot(st.x - ship.x, st.z - ship.z) > 26) return; sailing = true; sailSp = 0; st.x = ship.x; st.z = ship.z; st.yaw = ship.yaw; toast('⛵ أبحرت! المدفع للضرب، احذر القراصنة'); $('bShip').textContent = 'انزل'; $('bFire').textContent = 'مدفع'; }
  else { let ok = false; for (let d = 6; d <= 34; d += 2) { const px = st.x - Math.sin(st.yaw) * -d, pz = st.z + Math.cos(st.yaw) * d * 0; const qx = st.x + fwd.x * d, qz = st.z + fwd.z * d; if (height(qx, qz) > .3) { st.x = qx; st.z = qz; st.y = height(qx, qz); ok = true; break; } } if (ok) { sailing = false; sailSp = 0; toast('نزلت على الشاطئ'); $('bShip').textContent = 'أبحر'; $('bFire').textContent = 'اضرب'; } else toast('مفيش شاطئ قدامك، قرّب للبر'); }
}
let quest = 0; const QS = ['كلّم شيخ المدينة قدام القلعة', 'وصّل الرسالة للملكة ميزوكي في المملكة الشراعية', ''];
const ELDER = 5, QUEEN = 9; armyPos[ELDER] = [-4, -83, 1, 1.5]; npcBY[ELDER] = height(-4, -83); armyPos[QUEEN] = [120, 1449, 1, 1.5]; npcBY[QUEEN] = height(120, 1449);
// ---- royal guards, pirates, cannons
const KGN = 8, kgM = new THREE.InstancedMesh(guardGeo, new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x7fe8f0 }), KGN); kgM.frustumCulled = false; kgM.castShadow = true; scene.add(kgM);
const KG = []; for (let i = 0; i < KGN; i++) KG.push({ hx: 88 + (i % 4) * 22 + (i > 3 ? 11 : 0), hz: i < 4 ? 1466 : 1458, x: 0, z: 0, hp: 4, hostile: false, cool: 1, ph: i * 1.7, dead: 0, ang: 0 });
for (const g of KG) { g.x = g.hx; g.z = g.hz; }
function kgTick(dt) {
  for (let i = 0; i < KGN; i++) {
    const g = KG[i]; let sc = 1.15;
    if (g.dead > 0) { g.dead -= dt; sc = 0; if (g.dead <= 0) { g.hp = 4; g.hostile = false; g.x = g.hx; g.z = g.hz; } }
    else { const dx = st.x - g.x, dz = st.z - g.z, d = Math.hypot(dx, dz), hot = (g.hostile || st.wanted > 0) && d < 90 && st.mode === 'walk' && !sailing;
      if (hot) { g.ang = Math.atan2(-dx, -dz); if (d > 2.2) { const c = collide(g.x + dx / d * 6.5 * dt + (g.kx || 0) * dt, g.z + dz / d * 6.5 * dt + (g.kz || 0) * dt, .7); g.x = c[0]; g.z = c[1]; } else { g.cool -= dt; if (g.cool <= 0) { g.cool = 1.1; hurt(8); } } g.kx = (g.kx || 0) * .9; g.kz = (g.kz || 0) * .9; }
      else { g.hostile = g.hostile && d < 140; g.x = lerp(g.x, g.hx + Math.sin(st.t * .5 + g.ph) * 4, .02); g.z = lerp(g.z, g.hz, .02); g.ang = Math.PI + Math.sin(st.t * .5 + g.ph) * .3; } }
    Q.setFromEuler(E.set(0, g.ang, 0)); M.compose(V3.set(g.x, height(g.x, g.z), g.z), Q, Sc.set(sc, sc, sc)); kgM.setMatrixAt(i, M);
  }
  kgM.instanceMatrix.needsUpdate = true;
}
function hitKG() { let n = 0; const fx = Math.sin(st.yaw) * -1, fz = -Math.cos(st.yaw); for (const g of KG) { if (g.dead > 0) continue; const dx = g.x - st.x, dz = g.z - st.z, d = Math.hypot(dx, dz); if (d < 3.8 * ATKR() && (dx * fwd.x + dz * fwd.z) > -.3 * d) { g.hp--; n++; if (!g.hostile) { addWanted(1, 150); } for (const o of KG) o.hostile = true; g.kx = dx / (d || 1) * 4; g.kz = dz / (d || 1) * 4; burst(g.x, st.y + 1.5, g.z, 12); if (g.hp <= 0) { g.dead = 60; burst(g.x, st.y + 1, g.z, 40); st.score += 25; st.bounty += 100; } } } return n; }
let shipHp = 100, cbCool = 0; const CB = [], PIR = [];
const NPIR = 3; for (const p of [[-100, 1250], [330, 1350], [-60, 1680]]) { const m = new THREE.Mesh(shipG, new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x8a8a9a })); m.castShadow = true; m.scale.setScalar(1.1); scene.add(m); PIR.push({ m, x: p[0], z: p[1], hx: p[0], hz: p[1], yaw: Math.random() * 6, hp: 3, cool: 3, sink: 0, dead: 0 }); }
function splash(x, y, z) { for (let i = 0; i < 18; i++) emit(x + (Math.random() - .5) * 2, y, z + (Math.random() - .5) * 2, (Math.random() - .5) * 6, 4 + Math.random() * 6, (Math.random() - .5) * 6, 1.1, 4 + Math.random() * 4, 2); if (AC) sfx(140, 50, .3, .2, 'sine'); }
function fireCB(x, y, z, vx, vy, vz, own) { const sp = new THREE.Sprite(ballMat); sp.scale.set(3, 3, 1); sp.position.set(x, y, z); scene.add(sp); CB.push({ sp, vx, vy, vz, own }); if (AC) { thud(); swish(); } }
function cannon() { if (!sailing || cbCool > 0) return; cbCool = LV >= 7 ? .5 : .9; fireCB(st.x + fwd.x * 8, SEA_Y + 4, st.z + fwd.z * 8, fwd.x * 72, 20, fwd.z * 72, 0); }
function sinkShip() { toast('💥 غرقت السفينة! رجعت للميناء'); sailing = false; sailSp = 0; shipHp = 100; ship.x = 160; ship.z = 1060; ship.yaw = Math.PI; st.x = 138; st.z = 1056; st.y = height(138, 1056); st.score = Math.max(0, st.score - 100); $('bShip').textContent = 'أبحر'; $('bFire').textContent = 'اضرب'; }
function seaTick(dt) {
  cbCool -= dt; battle = false;
  for (const p of PIR) {
    if (p.dead > 0) { p.dead -= dt; if (p.sink > 0) { p.sink -= dt; p.m.position.y -= dt * 1.2; p.m.rotation.z += dt * .25; if (p.sink <= 0) p.m.visible = false; } if (p.dead <= 0) { p.hp = 3; p.x = p.hx; p.z = p.hz; p.m.visible = true; p.m.rotation.z = 0; } continue; }
    const dx = ship.x - p.x, dz = ship.z - p.z, d = Math.hypot(dx, dz), chase = sailing && d < 240; let ty = p.yaw, sp = 4;
    if (chase) { battle = true; ty = Math.atan2(-dx, -dz); sp = d > 75 ? 9 : d < 45 ? -3 : 2; } else { ty = p.yaw + .1 * Math.sin(st.t * .3 + p.hx); }
    let dy = ty - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += clamp(dy, -.5 * dt, .5 * dt);
    const nx = p.x - Math.sin(p.yaw) * sp * dt, nz = p.z - Math.cos(p.yaw) * sp * dt; if (height(nx, nz) < -2.4) { p.x = nx; p.z = nz; } else p.yaw += dt;
    p.m.position.set(p.x, SEA_Y + Math.sin(st.t * 1.2 + p.hx) * .2, p.z); p.m.rotation.y = p.yaw;
    p.cool -= dt; if (chase && d < 105 && d > 25 && p.cool <= 0) { p.cool = 3 + Math.random() * 1.5; const a = Math.atan2(dz, dx) + (Math.random() - .5) * .12; fireCB(p.x + dx / d * 6, SEA_Y + 4, p.z + dz / d * 6, dx / d * 60 + (Math.random() - .5) * 3, 18, dz / d * 60 + (Math.random() - .5) * 3, 1); }
  }
  for (let i = CB.length - 1; i >= 0; i--) {
    const c = CB[i]; c.vy -= 22 * dt; const q = c.sp.position; q.x += c.vx * dt; q.y += c.vy * dt; q.z += c.vz * dt; emit(q.x, q.y, q.z, 0, 0, 0, .5, 2.5);
    if (q.y < SEA_Y + .5) {
      splash(q.x, SEA_Y, q.z);
      if (c.own === 0) for (const p of PIR) if (p.dead <= 0 && Math.hypot(q.x - p.x, q.z - p.z) < 10) { p.hp--; burst(p.x, SEA_Y + 3, p.z, 24); if (p.hp <= 0) { p.dead = 50; p.sink = 3; st.score += 80; toast('🏴‍☠️ أغرقت سفينة قراصنة +80'); explode({ x: p.x, y: SEA_Y + 1, z: p.z }); } }
      if (c.own === 1 && sailing && Math.hypot(q.x - ship.x, q.z - ship.z) < 9) { shipHp -= (LV >= 6 ? 8 : 14); hurtT = .35; burst(ship.x, SEA_Y + 3, ship.z, 20); toast('سفينتك أصيبت! ' + Math.max(0, shipHp) + '%'); if (shipHp <= 0) sinkShip(); }
      scene.remove(c.sp); CB.splice(i, 1);
    } else if (c.own === 0 || true) { if (Math.hypot(q.x, q.z) > 2400) { scene.remove(c.sp); CB.splice(i, 1); } }
  }
  if (sailing) $('hpb').style.width = Math.max(0, shipHp) + '%';
}
// ===== v20: dash dodge, charged heavy slash, healing drops =====
let dashT = 0, dashCd = 0, dashDx = 0, dashDz = 0;
function dash() {
  if (st.mode !== 'walk' || sailing || dashCd > 0 || st.hp <= 0) return;
  dashCd = 2.2; dashT = .22; dashDx = fwd.x; dashDz = fwd.z; swish(); burst(st.x, st.y + 1, st.z, 14);
}
bD.addEventListener('pointerdown', e => { e.preventDefault(); dash(); });
addEventListener('keydown', e => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dash(); });
const ORBS = [], orbG = new THREE.SphereGeometry(.42, 8, 6), orbM = new THREE.MeshBasicMaterial({ color: 0x5aff8a });
function spawnOrb(x, z) { if (ORBS.length >= 10) return; const m = new THREE.Mesh(orbG, orbM); m.position.set(x, height(x, z) + 1.1, z); scene.add(m); ORBS.push({ m, x, z, t: 20 }); }
function orbTick(dt) {
  for (let i = ORBS.length - 1; i >= 0; i--) { const o = ORBS[i]; o.t -= dt; o.m.rotation.y += dt * 3; o.m.position.y = height(o.x, o.z) + 1.1 + Math.sin(st.t * 3 + i) * .25;
    if (st.mode === 'walk' && Math.hypot(o.x - st.x, o.z - st.z) < 1.8) { st.hp = Math.min(100, st.hp + 12); toast('💚 +12 صحة'); burst(o.x, st.y + 1.5, o.z, 14); if (AC) sfx(520, 880, .3, .12, 'sine'); o.t = 0; }
    if (o.t <= 0) { scene.remove(o.m); ORBS.splice(i, 1); } }
}
function heavyAttack() {
  window.__atk = (window.__atk | 0) + 1;
  attackT = .3; slash.position.set(st.x + fwd.x * 2.4, st.y + 2.2, st.z + fwd.z * 2.4); slash.rotation.z = -st.yaw + Math.PI * .9; slash.material.opacity = 1; slash.scale.setScalar(1.8); slash.material.color.setHex(0xffc44a); setTimeout(() => { slash.scale.setScalar(1); slash.material.color.setHex(0xffd9ec); }, 150);
  swish(); clash(); toast('💥 ضربة ثقيلة!');
  const sm = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); sm.position.set(st.x, st.y + .6, st.z); scene.add(sm); shocks.push({ m: sm, t: 0 });
  let hit = 0;
  for (let i = 0; i < army.count; i++) if (alive[i]) { const p = npcAt(i, st.t), dx = p[0] - st.x, dz = p[1] - st.z, d = Math.hypot(dx, dz); if (d < 5.6 && (dx * fwd.x + dz * fwd.z) > -.5 * d) { alive[i] = 0; hit++; burst(p[0], npcBY[i] + 1, p[1], 26); st.kills++; addWanted(1, 150); } }
  for (const o of G) { if (o.hp <= 0) continue; const dx = o.x - st.x, dz = o.z - st.z, d = Math.hypot(dx, dz); if (d < 5.8 && (dx * fwd.x + dz * fwd.z) > -.5 * d) { o.hp -= 2; hit++; burst(o.x, st.y + 1.5, o.z, 16); o.kx = dx / (d || 1) * 9; o.kz = dz / (d || 1) * 9; if (o.hp <= 0) { burst(o.x, st.y + 1, o.z, 40); st.score += 20; st.bounty += 100; wantedCool = 24; if (Math.random() < .3) spawnOrb(o.x, o.z); } } }
  for (const g of KG) { if (g.dead > 0) continue; const dx = g.x - st.x, dz = g.z - st.z, d = Math.hypot(dx, dz); if (d < 5.8 && (dx * fwd.x + dz * fwd.z) > -.5 * d) { g.hp -= 2; hit++; for (const o of KG) o.hostile = true; g.kx = dx / (d || 1) * 9; g.kz = dz / (d || 1) * 9; burst(g.x, st.y + 1.5, g.z, 16); if (g.hp <= 0) { g.dead = 60; burst(g.x, st.y + 1, g.z, 40); st.score += 25; st.bounty += 100; } } }
  for (const s of SAM) { if (s.dead > 0) continue; const dx = s.x - st.x, dz = s.z - st.z, d = Math.hypot(dx, dz); if (d < 5.8 && (dx * fwd.x + dz * fwd.z) > -.5 * d) { s.hp -= 2; hit++; s.duel = true; s.kx = dx / (d || 1) * 8; s.kz = dz / (d || 1) * 8; burst(s.x, st.y + 1.5, s.z, 18); if (s.hp <= 0) { s.dead = 90; s.duel = false; burst(s.x, st.y + 1, s.z, 46); st.score += 60; QP2.sam = (QP2.sam | 0) + 1; saveQ2(); toast('⚔️ مبارزة شريفة! +60'); petalChime(); if (Math.random() < .5) spawnOrb(s.x, s.z); } } }
  for (const s of NIN) { if (s.dead > 0) continue; const dx = s.x - st.x, dz = s.z - st.z, d = Math.hypot(dx, dz); if (d < 5.8 && (dx * fwd.x + dz * fwd.z) > -.5 * d) { s.hp -= 2; hit++; s.aggro = true; s.kx = dx / (d || 1) * 9; s.kz = dz / (d || 1) * 9; burst(s.x, st.y + 1.4, s.z, 18); if (s.hp <= 0) { s.dead = 120; s.aggro = false; burst(s.x, st.y + 1, s.z, 46); st.score += 50; QP2.nin = (QP2.nin | 0) + 1; saveQ2(); toast('🥷 هزمت نينجا! +50'); petalChime(); if (Math.random() < .5) spawnOrb(s.x, s.z); } } }
  hitSOLD(2, 5.8); if (hitBoss(2, 7)) clash();
  panic(st.x, st.z, 12);
  { const ns = hitStr(st.x + fwd.x * 3.2, st.z + fwd.z * 3.2, 3, 2); if (ns) thud(); }
  { const nb = hitBuildings(st.x + fwd.x * 3.2, st.z + fwd.z * 3.2, 2.2); if (nb) { thud(); if (nb >= 10) { addWanted(1, 120); toast('🏚️ المبنى انهار! وهيتبني تاني'); } } }
  if (hit) comboFx(2);
}
function setMode(m) {
  if (m === 'walk' && height(st.x, st.z) < -1.1) { toast('مفيش أرض تحتك، اهبط على الشاطئ'); return; }
  if (m === 'fly') sailing = false;
  if (m === st.mode) return; st.mode = m; document.body.classList.toggle('walk', m === 'walk');
  hero.scale.setScalar(m === 'walk' ? .5 : 1.05); if (m === 'walk') { st.y = height(st.x, st.z); st.pitch = 0; st.roll = 0; st.speed = 0; lean.rotation.x = -.05; fwd.set(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)); camSnap = true; if (Math.abs(camera.fov - 60) > .05) { camera.fov = 60; camera.updateProjectionMatrix(); } $('bLand').textContent = 'تحليق'; $('bFire').textContent = 'اضرب'; toast('هبطت. امشي وكلّم الناس'); }
  else { st.y += 8; st.pitch = .3; st.speed = 30; lean.rotation.x = -.2; $('bLand').textContent = 'هبوط'; $('bFire').textContent = 'بتلات'; $('dlg').style.display = 'none'; }
}
function walkMove(ix, iy, boost, dt) {
  if (sailing) { sailMove(ix, iy, boost, dt); return; }
  dashCd = Math.max(0, dashCd - dt);
  if (dashT > 0) {
    dashT -= dt; const r2 = collide(st.x + dashDx * 46 * dt, st.z + dashDz * 46 * dt, .6);
    if (height(r2[0], r2[1]) > -1.1) { st.x = clamp(r2[0], -1750, 1750); st.z = clamp(r2[1], -1750, 1750); }
    st.y = lerp(st.y, height(st.x, st.z), 1 - Math.exp(-12 * dt)); st.speed = 46;
    emit(st.x, st.y + 1.4, st.z, 0, .5, 0, .5, 2.2, 1); emit(st.x, st.y + .5, st.z, 0, .3, 0, .45, 1.8, 1);
    hero.position.set(st.x, st.y + 1.2, st.z); hero.rotation.set(0, st.yaw, 0); return;
  }
  st.yaw -= ix * 1.8 * dt; fwd.set(-Math.sin(st.yaw), 0, -Math.cos(st.yaw));
  const sp = iy > 0 ? (boost ? 11 : 6.5) : 3.5, v = iy * sp; const r = collide(st.x + fwd.x * v * dt, st.z + fwd.z * v * dt, .6); if (height(r[0], r[1]) < -1.1) { r[0] = st.x; r[1] = st.z; } st.x = clamp(r[0], -1750, 1750); st.z = clamp(r[1], -1750, 1750);
  st.y = lerp(st.y, height(st.x, st.z), 1 - Math.exp(-12 * dt)); st.speed = Math.abs(v); st.boost = boost ? 1 : 0; st.pitch = 0; st.roll = 0;
  hero.position.set(st.x, st.y + Math.abs(Math.sin(st.t * 11)) * .1 * Math.min(1, st.speed / 4) + 1.2, st.z); hero.rotation.set(0, st.yaw, 0);
  if (attackT > 0) { attackT -= dt; lean.rotation.y = lerp(-1.1, 1.1, 1 - attackT / .3); if (attackT <= 0) lean.rotation.y = 0; }
}
let camSnap = false;
function walkCamera(dt) {
  camPos.set(st.x - fwd.x * 8.4, st.y + 4.3, st.z - fwd.z * 8.4); { const f = camClear(camPos.x, camPos.z, 1.6); if (f < 1) { camPos.x = st.x + (camPos.x - st.x) * f; camPos.z = st.z + (camPos.z - st.z) * f; camPos.y = st.y + 4.3 + (1 - f) * 2; } } if (camSnap) { camera.position.copy(camPos); camSnap = false; } else camera.position.lerp(camPos, 1 - Math.exp(-8 * dt));
  const cg = Math.max(height(camera.position.x, camera.position.z), SEA_Y) + 2; if (camera.position.y < cg) camera.position.y = cg;
  camera.up.set(0, 1, 0); camLook.set(st.x + fwd.x * 6.5, st.y + 1.9, st.z + fwd.z * 6.5); camera.lookAt(camLook);
  if (Math.abs(camera.fov - 60) > .05) { camera.fov = lerp(camera.fov, 60, .1); camera.updateProjectionMatrix(); }
}
function nearestNpc(range) { let b = -1, bd = range * range; for (let i = 0; i < army.count; i++) if (alive[i]) { const p = npcAt(i, st.t), dx = p[0] - st.x, dz = p[1] - st.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; b = i; } } return b; }
function talk() {
  if (st.mode !== 'walk') return; if (chTalk()) return; const i = nearestNpc(4.8); if (i < 0) { toast('مفيش حد قريب'); return; }
  if (i !== curNpc) { curNpc = i; talkIdx = 0; } else talkIdx++;
  const F = FAM[npcFam[i]], fr = npcRole[i], role = F.job, name = F.names[fr];
  const kid = fr === 2 || fr === 3, job = kid ? (fr === 2 ? 'طالب' : 'طالبة') : fr >= 4 ? (fr === 4 ? 'جدّ العائلة' : 'جدّة العائلة') : JOBS[F.job][fr];
  const rel = [['زوجتي ' + F.names[1] + ' وأولادنا ' + F.names[2] + ' و' + F.names[3], 'ابني ' + F.names[2] + ' شاطر بس بيلعب كتير'], ['زوجي ' + F.names[0] + ' تعبان من الشغل بس ما بيشتكيش', 'بنتي ' + F.names[3] + ' عايزة تبقى بحّارة'], ['أخويا الصغير ' + F.names[3] + ' دايمًا بيلحقني', 'أنا أبويا ' + F.names[0] + ' وأمي ' + F.names[1]], ['أخويا ' + F.names[2] + ' بيلعب معايا في الحقل', 'جدي ' + F.names[4] + ' بيحكي لنا حكايات'], ['ابني ' + F.names[0] + ' شايل البيت كله', 'حفيدي ' + F.names[2] + ' دلوعي'], ['ابنتي ' + F.names[1] + ' أحسن طباخة في الحي', 'حفيدتي ' + F.names[3] + ' زي القمر']][fr];
  let line = st.wanted > 0 ? ANGRY[talkIdx % 3] : [LINES[role][0], 'أنا من عيلة ' + F.s + '. ' + rel[0] + '.', TRAIT[F.trait] + '. ' + rel[1] + '.'][talkIdx % 3];
  if (!kid && st.wanted <= 0 && talkIdx % 3 === 0 && fr < 4) line = LINES[role][(talkIdx / 3 | 0) % 3];
  let nm = name + ' ' + F.s, rl = job;
  if (st.wanted <= 0 && !F.met.has(fr)) { F.met.add(fr); if (F.met.size === 6) { QP2.fam = (QP2.fam | 0) + 1; toast('👪 تعرّفت على كل عيلة ' + F.s + '! (' + QP2.fam + ')'); st.score += 40; saveQ2(); } }
  if (i === ELDER) { nm = 'الشيخ هيروشي'; rl = 'شيخ المدينة'; if (quest === 0) { quest = 1; line = 'خد الرسالة دي للملكة ميزوكي في المملكة الشراعية. اركب السفينة من الميناء الجنوبي أو امشي على الطريق الطويل.'; } else line = 'الرسالة معاك؟ الملكة مستنياها.'; }
  else if (i === QUEEN) { nm = 'الملكة ميزوكي'; rl = 'ملكة الجزيرة'; if (!QP2.amb.includes('mizuki')) { QP2.amb.push('mizuki'); saveQ2(); } if (quest === 1) { quest = 2; st.score += 500; line = 'شكرًا يا مسافر! الرسالة دي بتنقذ مملكتنا. خد المكافأة.'; toast('🏆 أنهيت المهمة +500'); } else line = quest === 2 ? 'مملكتنا آمنة بفضلك. الحرس بيحمي الميناء.' : 'أهلا بيك في مملكتنا الشراعية.'; }
  $('dlg').innerHTML = '<b>' + nm + '</b> <small>(' + rl + ')</small><div>' + line + '</div>'; $('dlg').style.display = 'block'; dlgT = 5;
  if (!talked.has(i)) { talked.add(i); st.score += 2; if (AC) sfx(660, 880, .3, .08, 'triangle'); }
}
function addWanted(n, b) { const was = st.wanted; st.wanted = Math.min(5, Math.max(st.wanted, 0) + n); st.bounty += b; wantedCool = 24; if (!was) toast('⭐ أصبحت مطلوبًا! الحرس قادم'); }
function attack() {
  window.__atk = (window.__atk | 0) + 1;
  attackT = .3; slash.position.set(st.x + fwd.x * 1.8, st.y + 2.4, st.z + fwd.z * 1.8); slash.rotation.z = -st.yaw + Math.PI * .9; slash.material.opacity = .9; swish();
  let hit = 0, civ = 0, gh = 0, gd = 0;
  for (let i = 0; i < army.count; i++) if (alive[i]) { const p = npcAt(i, st.t), dx = p[0] - st.x, dz = p[1] - st.z, d = Math.hypot(dx, dz); if (d < 3.6 * ATKR() && (dx * fwd.x + dz * fwd.z) > -.3 * d) { alive[i] = 0; hit++; civ++; burst(p[0], npcBY[i] + 1, p[1], 26); st.kills++; addWanted(1, 150); } }
  for (let g = 0; g < G.length; g++) { const o = G[g]; if (o.hp <= 0) continue; const dx = o.x - st.x, dz = o.z - st.z, d = Math.hypot(dx, dz); if (d < 3.8 && (dx * fwd.x + dz * fwd.z) > -.3 * d) { o.hp--; hit++; gh++; burst(o.x, st.y + 1.5, o.z, 12); o.kx = dx / (d || 1) * 4; o.kz = dz / (d || 1) * 4; if (o.hp <= 0) { gd++; burst(o.x, st.y + 1, o.z, 40); st.score += 20; st.bounty += 100; wantedCool = 24; if (st.wanted < 5 && Math.random() < .35) st.wanted++; if (Math.random() < .3) spawnOrb(o.x, o.z); } } }
  if (hitKG()) { clash(); } if (hitBoss(1, 6)) clash(); if (hitSAM() + hitNIN() + hitSOLD()) clash();
  panic(st.x, st.z, 9); { const ns = hitStr(st.x + fwd.x * 2.6, st.z + fwd.z * 2.6, 2.2, 1); if (ns) thud(); }
  { const nb = hitBuildings(st.x + fwd.x * 2.6, st.z + fwd.z * 2.6, 1.6); if (nb) { thud(); if (nb >= 10) { addWanted(1, 120); toast('🏚️ المبنى انهار! وهيتبني تاني'); } } }
  if (civ) { thud(); petalChime(); } if (gh) { clash(); if (gd) petalChime(); } 
}
function spawnGuard() {
  const a = Math.random() * 6.28, r = 36 + Math.random() * 18; const c = collide(st.x + Math.cos(a) * r, st.z + Math.sin(a) * r, 1); if (height(c[0], c[1]) < -1) return;
  const slot = G.findIndex(o => o.hp <= 0); const o = { x: c[0], z: c[1], hp: 3, cool: 1.2, kx: 0, kz: 0, ang: 0 }; if (slot >= 0) G[slot] = o; else if (G.length < NG) G.push(o);
}

// ===== progression: levels, skills, saved locally =====
const SK = [null, null, 'درع الساموراي: ضرر أقل 25%', 'ضربة واسعة: مدى السيف أكبر', 'شفاء سريع', '🔥 عاصفة اللهب (زر جديد)', 'سفينة مدرّعة: ضرر أقل', 'مدفع سريع', '👑 المحارب الأسطوري'];
const MAXLV = 8; let LV = 1, XP = 0, lastScore = 0, abilCd = 0;
try { const j = JSON.parse(localStorage.getItem('ember-prog') || 'null'); if (j) { LV = Math.min(MAXLV, j.lv | 0 || 1); XP = j.xp | 0; } } catch (e) { }
const need = l => Math.round(120 * Math.pow(l, 1.45));
function saveProg() { try { localStorage.setItem('ember-prog', JSON.stringify({ lv: LV, xp: XP })); } catch (e) { } }
function ATKR() { return LV >= 3 ? 1.4 : 1; }
const pw = document.createElement('div'); pw.style.cssText = 'position:absolute;top:calc(146px + env(safe-area-inset-top));left:12px;font:700 12px sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;direction:rtl'; pw.innerHTML = '<span id="lvT"></span><div style="width:110px;height:5px;border-radius:3px;background:#0006;margin-top:3px;overflow:hidden"><div id="xpB" style="height:100%;background:#ffd36a;width:0"></div></div>'; document.body.appendChild(pw);
const bA = document.createElement('div'); bA.className = 'btn'; bA.id = 'bAbil'; bA.style.cssText = 'right:calc(190px + env(safe-area-inset-right));bottom:calc(40px + env(safe-area-inset-bottom));width:60px;height:60px;font-size:12px;display:none;background:#c4601faa;border-color:#ffd36a'; bA.textContent = 'لهب'; document.body.appendChild(bA);
function progHud() { $('lvT').textContent = 'مستوى ' + LV + (LV >= MAXLV ? ' ★' : ''); $('xpB').style.width = (LV >= MAXLV ? 100 : Math.min(100, XP / need(LV) * 100)) + '%'; bA.style.display = LV >= 5 && st.mode === 'walk' ? 'flex' : 'none'; bA.style.opacity = abilCd > 0 ? .4 : 1; bD.style.opacity = dashCd > 0 ? .4 : 1; bF.style.borderColor = holdT >= .9 ? '#ffd36a' : ''; }
function addXP(n) { if (LV >= MAXLV) return; XP += n; while (LV < MAXLV && XP >= need(LV)) { XP -= need(LV); LV++; toast('⭐ مستوى ' + LV + '! ' + SK[LV]); levelFx(); } saveProg(); }
function levelFx() { burst(st.x, st.y + 2, st.z, 50); if (AC) [0, 4, 7, 12].forEach((k, i) => setTimeout(() => sfx(440 * Math.pow(2, k / 12), 440 * Math.pow(2, k / 12), .6, .12, 'triangle'), i * 110)); }
var drsT = 0, drsN = 0, drsMax = 0; function drs(dt) { return; if (P.get('q')) return; if (!drsMax) drsMax = scale; drsT += dt; drsN++; if (drsN >= 90) { const a = drsT / drsN; drsT = 0; drsN = 0; let n = scale; if (a > .034) n = Math.max(.7, scale - .1); else if (a < .021) n = Math.min(drsMax, scale + .05); if (Math.abs(n - scale) > .01) { scale = n; resize(); } } }
// floating sky lanterns: one instanced draw call
const LN = 60, lnM = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 3), new THREE.MeshBasicMaterial({ color: 0xffb84a, side: THREE.DoubleSide, fog: false }), LN); lnM.frustumCulled = false; scene.add(lnM);
const lnP = []; for (let i = 0; i < LN; i++) lnP.push({ x: (Math.random() - .5) * 700, y: 20 + Math.random() * 120, z: 1100 + Math.random() * 700, s: .5 + Math.random() * .8, p: Math.random() * 6.28 });
const lnD = new THREE.Object3D(); let lnT = 0;
function lanterns(dt) { lnT += dt; for (let i = 0; i < LN; i++) { const l = lnP[i]; l.y += l.s * 2.2 * dt; if (l.y > 170) l.y = 15; lnD.position.set(l.x + Math.sin(lnT * .4 + l.p) * 6, l.y, l.z); lnD.rotation.y = st.yaw; lnD.updateMatrix(); lnM.setMatrixAt(i, lnD.matrix); } lnM.instanceMatrix.needsUpdate = true; }
// sea treasures: 3 gold beacons, found by sailing near them (counts as discoveries)
for (const [n, x, z] of [['كنز البحّارة الغارق', -420, 1250], ['صدفة اللؤلؤ', 520, 1300], ['منارة الأمواج', -300, 1750]]) { POIS.push({ n, x, z, r: 60 }); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 90, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); b.position.set(x, SEA_Y + 45, z); b.frustumCulled = false; scene.add(b); }
// ===== side quests, rewards and costumes (saved locally) =====
const COS = [['العباءة الحمراء', 0xc43a2e], ['عباءة الأمواج', 0x2a6ac4], ['عباءة الذهب', 0xe8b84a], ['عباءة الحرس', 0x7a1230], ['عباءة الأسطورة', 0x2f8a90], ['عباءة الشوغون', 0x1a1426], ['عباءة الأصدقاء', 0xe86a8a], ['عباءة السيّاف', 0x2a3a78], ['عباءة الظل', 0x3a3a4a]];
const SEAN = new Set(['كنز البحّارة الغارق', 'صدفة اللؤلؤ', 'منارة الأمواج']);
const QD = [
  { n: 'صائد القراصنة', d: 'أغرق 3 سفن قراصنة', goal: 3, k: 'pir', xp: 300, cos: 1 },
  { n: 'جامع الكنوز', d: 'اكتشف 3 كنوز بحرية', goal: 3, k: 'sea', xp: 250, cos: 2 },
  { n: 'حامي المدينة', d: 'اهزم 6 حرّاس الشوارع', goal: 6, k: 'gd', xp: 300, cos: 3 },
  { n: 'حارس القصر', d: 'اهزم 4 حرّاس القصر الملكي', goal: 4, k: 'kg', xp: 400, cos: 0 },
  { n: 'المحارب الصاعد', d: 'اوصل لمستوى 5', goal: 5, k: 'lv', xp: 500, cos: 4 },
  { n: 'سيّد الظلال', d: 'اهزم شوغون الظل (شمال شرق القلعة)', goal: 1, k: 'boss', xp: 1500, cos: 5 },
  { n: 'صديق العائلات', d: 'تعرّف على كل أفراد 4 عائلات (كلّمهم كلهم)', goal: 4, k: 'fam', xp: 600, cos: 6 },
  { n: 'سيّد المبارزة', d: 'اهزم 5 ساموراي في مبارزة شريفة', goal: 5, k: 'sam', xp: 700, cos: 7 },
  { n: 'صائد الظلال', d: 'اهزم 6 نينجا في غابة الظلال', goal: 6, k: 'nin', xp: 700, cos: 8 }];
let QP2 = { sam: 0, nin: 0, fam: 0, boss: 0, pir: 0, sea: 0, gd: 0, kg: 0, done: [], cos: [0], cur: 0 };
try { const j = JSON.parse(localStorage.getItem('ember-q2') || 'null'); if (j) QP2 = Object.assign(QP2, j); } catch (e) { }
function saveQ2() { try { localStorage.setItem('ember-q2', JSON.stringify(QP2)); } catch (e) { } }
function applyCos() { const c = COS[QP2.cur] || COS[0]; hero.userData.cape.material.color.setHex(c[1]); }
function qProg(q) { return q.k === 'lv' ? LV : QP2[q.k]; }
function qTick() {
  const sig0 = QP2.pir + QP2.kg + QP2.gd + QP2.sea;
  for (const p of PIR) { if (p.dead > 0 && !p._c) { p._c = 1; QP2.pir++; } else if (p.dead <= 0) p._c = 0; }
  for (const g of KG) { if (g.dead > 0 && !g._c) { g._c = 1; QP2.kg++; } else if (g.dead <= 0) g._c = 0; }
  for (const o of G) { if (o.hp <= 0 && !o._c) { o._c = 1; QP2.gd++; } }
  let sea = 0; for (const q of POIS) if (q.d && SEAN.has(q.n)) sea++; if (sea > QP2.sea) QP2.sea = sea;
  if (QP2.pir + QP2.kg + QP2.gd + QP2.sea !== sig0) saveQ2();
  for (let i = 0; i < QD.length; i++) { const q = QD[i]; if (QP2.done.includes(i) || qProg(q) < q.goal) continue; QP2.done.push(i); if (!QP2.cos.includes(q.cos)) QP2.cos.push(q.cos); toast('🏆 أنجزت: ' + q.n + ' (+' + q.xp + ' خبرة، فتحت ' + COS[q.cos][0] + ')'); addXP(q.xp); levelFx(); saveQ2(); renderQ(); }
}
const qb = document.createElement('div'); qb.className = 'btn'; qb.style.cssText = 'top:calc(46px + env(safe-area-inset-top));right:calc(160px + env(safe-area-inset-right));width:34px;height:34px;border-radius:17px;font-size:11px;padding:0;line-height:34px;text-align:center'; qb.textContent = 'مهام'; document.body.appendChild(qb);
const qp = document.createElement('div'); qp.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(86vw,460px);max-height:80vh;overflow:auto;background:#241238ee;border:2px solid #ffc87a99;border-radius:14px;padding:10px 12px;color:#fff;font:600 13px sans-serif;direction:rtl;display:none;pointer-events:auto;z-index:20'; document.body.appendChild(qp);
function renderQ() { let h = '<div style="font-size:15px;margin-bottom:6px">المهام والأزياء <span id="qx" style="float:left;padding:2px 10px;border:1px solid #fff6;border-radius:10px">✕</span></div>'; QD.forEach((q, i) => { const p = Math.min(qProg(q), q.goal), dn = QP2.done.includes(i); h += `<div style="margin:5px 0;opacity:${dn ? .6 : 1}">${dn ? '✅' : '⬜'} <b>${q.n}</b>: ${q.d} (${p}/${q.goal})<div style="font-size:11px;color:#ffd36a">جائزة: ${q.xp} خبرة + ${COS[q.cos][0]}</div></div>`; }); h += '<div style="margin-top:8px">الأزياء:</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">'; COS.forEach((c, i) => { const ok = QP2.cos.includes(i); h += `<span data-c="${i}" style="padding:6px 10px;border-radius:10px;border:2px solid ${QP2.cur === i ? '#ffd36a' : '#fff4'};background:${ok ? '#' + c[1].toString(16).padStart(6, '0') + 'cc' : '#0008'};opacity:${ok ? 1 : .45}">${ok ? c[0] : '🔒'}</span>`; }); h += '</div>'; qp.innerHTML = h; }
qp.addEventListener('pointerdown', e => { e.stopPropagation(); const t = e.target; if (t.id === 'qx') qp.style.display = 'none'; else if (t.dataset && t.dataset.c !== undefined && QP2.cos.includes(+t.dataset.c)) { QP2.cur = +t.dataset.c; applyCos(); saveQ2(); renderQ(); } });
qb.addEventListener('pointerdown', e => { e.preventDefault(); renderQ(); qp.style.display = qp.style.display === 'block' ? 'none' : 'block'; });
applyCos();
// ===== recorded-style music tracks (generated offline, original), crossfaded by situation =====
const TR = {}; let trCur = null, trLoading = false;
async function loadTrack(n) { try { const r = await fetch(n + '.ogg'); if (!r.ok) return; const b = new Blob([await r.arrayBuffer()], { type: 'audio/ogg' }); const a = new Audio(URL.createObjectURL(b)); a.loop = true; const src = AC.createMediaElementSource(a), g = AC.createGain(); g.gain.value = 0; src.connect(g); g.connect(master); TR[n] = { a, g }; } catch (e) { } }
function loadTracks() { if (trLoading || !AC) return; trLoading = true; ['village', 'market', 'sea', 'battle'].reduce((p, n) => p.then(() => loadTrack(n)), Promise.resolve()); }
function trWant() { return sailing ? 'sea' : (battle || st.wanted > 0 || (BS.aggro && BS.dead <= 0)) ? 'battle' : st.mode === 'walk' ? 'village' : 'market'; }
function trTick() {
  if (!AC || !st.run) return; const w = trWant(); if (w === trCur || !TR[w]) return; const old = trCur && TR[trCur], n = TR[w]; trCur = w;
  n.a.play().catch(() => { trCur = null; }); const t = AC.currentTime; n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(.85, t, .8);
  if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, .8); setTimeout(() => { if (TR[trCur] !== old) old.a.pause(); }, 4000); }
  if (musicBus) musicBus.gain.value = .25;
}
// ===== boss: شوغون الظل (Shadow Shogun) =====
const BS = { x: 150, z: -330, hp: 40, max: 40, cool: 0, wave: 0, tel: 0, dead: 0, g: new THREE.Group(), aggro: false };
{ const mk = (geo, col, em) => new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col, emissive: em || 0 }));
  const body = mk(new THREE.ConeGeometry(2.4, 7, 7, 1, true), 0x16131f); body.position.y = 3.5; body.material.side = THREE.DoubleSide;
  const sash = mk(new THREE.CylinderGeometry(1.25, 1.35, .6, 7, 1, true), 0xb8902a, 0x2a1c00); sash.position.y = 3.6; sash.material.side = THREE.DoubleSide;
  const head = mk(new THREE.SphereGeometry(1, 7, 5), 0xb08a74); head.position.y = 7.8;
  const hat = mk(new THREE.ConeGeometry(2.3, 1.1, 7, 1, true), 0x3a1020); hat.position.y = 8.9; hat.material.side = THREE.DoubleSide;
  const horn1 = mk(new THREE.ConeGeometry(.28, 1.8, 4), 0xd8c070), horn2 = horn1.clone(); horn1.position.set(-1.2, 9.6, 0); horn1.rotation.z = .5; horn2.position.set(1.2, 9.6, 0); horn2.rotation.z = -.5;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(.2, 4, 3), new THREE.MeshBasicMaterial({ color: 0xff3a2a })), eye2 = eye.clone(); eye.position.set(-.35, 7.9, .85); eye2.position.set(.35, 7.9, .85);
  const blade = mk(new THREE.BoxGeometry(.25, 7.5, .5), 0xcfd8e8, 0x223344); blade.position.set(2.6, 5.2, .6); blade.rotation.z = -.35;
  const aura = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 10, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xb0204a, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); aura.position.y = 5;
  BS.g.add(body, sash, head, hat, horn1, horn2, eye, eye2, blade, aura); BS.g.userData.aura = aura; scene.add(BS.g);
  const c = collide(BS.x, BS.z, 3); BS.x = c[0]; BS.z = c[1]; BS.g.position.set(BS.x, Math.max(height(BS.x, BS.z), SEA_Y), BS.z); }
const bossBar = document.createElement('div'); bossBar.style.cssText = 'position:absolute;top:70px;left:50%;transform:translateX(-50%);width:min(60vw,320px);display:none;pointer-events:none;text-align:center;font:700 13px sans-serif;color:#fff;text-shadow:0 1px 3px #000;direction:rtl'; bossBar.innerHTML = '<div>☠ شوغون الظل</div><div style="height:9px;border:1px solid #fff8;border-radius:6px;overflow:hidden;background:#0007;margin-top:2px"><div id="bsB" style="height:100%;width:100%;background:linear-gradient(90deg,#b0204a,#ff6a3a)"></div></div>'; document.body.appendChild(bossBar);
function hitBoss(dmg, range) { if (BS.dead > 0) return false; if (Math.hypot(BS.x - st.x, BS.z - st.z) > range) return false; BS.hp -= dmg; BS.aggro = true; burst(BS.x, BS.g.position.y + 5, BS.z, 16); if (BS.hp <= 0) { BS.dead = 180; BS.g.visible = false; QP2.boss = (QP2.boss | 0) + 1; burst(BS.x, BS.g.position.y + 4, BS.z, 90); st.score += 600; toast('⚔️ هزمت شوغون الظل!'); levelFx(); saveQ2(); } return true; }
function bossTick(dt) {
  if (BS.dead > 0) { BS.dead -= dt; bossBar.style.display = 'none'; if (BS.dead <= 0) { BS.hp = BS.max; BS.g.visible = true; BS.aggro = false; } return; }
  const dx = st.x - BS.x, dz = st.z - BS.z, d = Math.hypot(dx, dz) || 1;
  if (d < 90 && st.mode === 'walk' && !sailing) BS.aggro = true; else if (d > 160) { BS.aggro = false; BS.hp = Math.min(BS.max, BS.hp + 4 * dt); }
  bossBar.style.display = BS.aggro ? 'block' : 'none'; $('bsB').style.width = Math.max(0, BS.hp / BS.max * 100) + '%'; BS.g.userData.aura.material.opacity = .18 + .08 * Math.sin(st.t * 4);
  if (!BS.aggro) return; battle = true;
  BS.g.rotation.y = Math.atan2(dx, dz);
  if (d > 5) { const sp = 6.5 * dt, nx = BS.x + dx / d * sp, nz = BS.z + dz / d * sp, c = collide(nx, nz, 3); if (height(c[0], c[1]) > -1) { BS.x = c[0]; BS.z = c[1]; } }
  BS.g.position.set(BS.x, Math.max(height(BS.x, BS.z), SEA_Y), BS.z);
  BS.cool -= dt; if (d < 6.5 && BS.cool <= 0 && st.mode === 'walk') { BS.cool = 1.3; hurt(10); clash(); }
  BS.wave -= dt; if (BS.wave <= 0 && BS.tel <= 0) { BS.tel = 1.4; BS.wave = 6.5; toast('⚠ شوغون الظل يجهّز موجة نار! ابتعد'); }
  if (BS.tel > 0) { BS.tel -= dt; if (Math.random() < .5) emit(BS.x + (Math.random() - .5) * 18, BS.g.position.y + .6, BS.z + (Math.random() - .5) * 18, 0, 3, 0, .8, 5); if (BS.tel <= 0) { burst(BS.x, BS.g.position.y + 1, BS.z, 60); if (d < 15 && st.mode === 'walk' && !sailing) { hurt(22); clash(); } } }
}

// ===== v16: samurai duels, ninjas, shuriken, combo =====
POIS.push({ n: 'دوجو الساموراي', x: -300, z: -150, r: 55 }, { n: 'غابة الظلال', x: -420, z: -260, r: 130 });
const T = THREE, rz = (g, a, x, y, z) => { g.rotateZ(a); g.translate(x, y, z); return g; };
const samGeo = mergeCol([
  [new T.ConeGeometry(.6, 1.7, 8, 1, true).translate(0, .85, 0), 0x2a3a78],
  [new T.CylinderGeometry(.5, .7, .5, 8, 1, true).translate(0, .4, 0), 0x1c2850],
  [new T.BoxGeometry(.62, .62, .4).translate(0, 1.2, .05), 0x8a2a2a],
  [new T.BoxGeometry(.5, .08, .42).translate(0, 1.0, .05), 0xd8b050],
  [new T.BoxGeometry(.5, .08, .42).translate(0, 1.2, .05), 0xd8b050],
  [new T.BoxGeometry(.4, .3, .5).translate(-.62, 1.5, 0), 0x16204a], [new T.BoxGeometry(.4, .3, .5).translate(.62, 1.5, 0), 0x16204a],
  [new T.BoxGeometry(.4, .06, .5).translate(-.62, 1.36, 0), 0xd8b050], [new T.BoxGeometry(.4, .06, .5).translate(.62, 1.36, 0), 0xd8b050],
  [new T.BoxGeometry(.5, .3, .1).translate(0, 1.0, .4), 0xd8b050],
  [new T.SphereGeometry(.26, 8, 6).translate(0, 1.85, 0), 0xe8b08a],
  [new T.BoxGeometry(.07, .05, .04).translate(-.1, 1.9, .24), 0x1a1010], [new T.BoxGeometry(.07, .05, .04).translate(.1, 1.9, .24), 0x1a1010],
  [new T.BoxGeometry(.16, .035, .04).translate(0, 1.76, .25), 0x6a2a20],
  [new T.BoxGeometry(.1, .24, .1).translate(0, 2.0, -.24), 0x101018],
  [new T.ConeGeometry(.54, .4, 8).translate(0, 2.15, 0), 0x10142c],
  [new T.BoxGeometry(.8, .12, .55).translate(0, 1.98, -.08), 0x10142c],
  [rz(new T.ConeGeometry(.07, .7, 4), .6, -.36, 2.5, 0), 0xe0b050], [rz(new T.ConeGeometry(.07, .7, 4), -.6, .36, 2.5, 0), 0xe0b050],
  [new T.BoxGeometry(.1, .24, .06).translate(0, 2.45, .3), 0xd8b050],
  [rz(new T.BoxGeometry(.06, 1.6, .12), -.5, .72, 1.1, 0), 0xe4ecf8], [rz(new T.BoxGeometry(.2, .05, .2), -.5, .45, .35, 0), 0xd8b050], [rz(new T.BoxGeometry(.08, .45, .1), -.5, .36, .15, 0), 0x2a1a1a],
  [rz(new T.BoxGeometry(.08, 1.0, .15), .9, -.5, 1.0, -.25), 0x101018], [rz(new T.BoxGeometry(.1, .3, .12), .9, -.1, .55, -.25), 0xd8b050]]);
const ninGeo = mergeCol([
  [new T.ConeGeometry(.46, 1.65, 7, 1, true).translate(0, .82, 0), 0x14141c],
  [new T.BoxGeometry(.5, .5, .32).translate(0, 1.22, 0), 0x1a1a26],
  [new T.BoxGeometry(.55, .14, .36).translate(0, 1.02, 0), 0x7a1622],
  [new T.BoxGeometry(.12, .5, .08).translate(.12, .7, .28), 0x7a1622],
  [new T.SphereGeometry(.24, 8, 6).translate(0, 1.76, 0), 0x16161e],
  [new T.BoxGeometry(.38, .09, .06).translate(0, 1.8, .2), 0xd8b090],
  [new T.BoxGeometry(.08, .06, .04).translate(-.07, 1.8, .23), 0xff4a3a], [new T.BoxGeometry(.08, .06, .04).translate(.07, 1.8, .23), 0xff4a3a],
  [new T.BoxGeometry(.5, .16, .3).translate(0, 1.62, 0), 0x0c0c14],
  [rz(new T.BoxGeometry(.24, .06, .06), .5, -.3, 1.55, -.22), 0x7a1622], [rz(new T.BoxGeometry(.24, .06, .06), -.4, -.38, 1.42, -.22), 0x7a1622],
  [new T.ConeGeometry(.42, .5, 7).translate(0, 2.0, 0), 0x0c0c14],
  [new T.OctahedronGeometry(.18).translate(.3, .95, .25), 0x9aa4b8], [new T.OctahedronGeometry(.15).translate(-.3, .95, .25), 0x9aa4b8],
  [rz(new T.BoxGeometry(.06, 1.2, .12), .8, .1, 1.3, -.3), 0xc8d0dc], [rz(new T.BoxGeometry(.1, .3, .12), .8, .6, 1.8, -.3), 0x1a1a1a],
  [new T.BoxGeometry(.1, .35, .1).translate(.5, 1.1, .05), 0x9aa4b8]]);
const shuG = (() => { const s = new T.Shape(); const R = .55, r = .15; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } s.closePath(); return new T.ShapeGeometry(s); })();
const SAMN = 10, samM = new THREE.InstancedMesh(samGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), SAMN); samM.frustumCulled = false; samM.castShadow = true; scene.add(samM);
const NINN = 8, ninM = new THREE.InstancedMesh(ninGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), NINN); ninM.frustumCulled = false; ninM.castShadow = true; scene.add(ninM);
const SAM = [], NIN = [], SHU = [];
for (const [x, z] of [[-318, -168], [-282, -168], [-322, -132], [-278, -132], [-300, -176], [-300, -124], [80, 1440], [160, 1440], [80, 1478], [160, 1478]]) SAM.push({ hx: x, hz: z, x, z, hp: 5, cool: 1.5, ph: Math.random() * 6.28, dead: 0, ang: Math.PI, duel: false, met: false, kx: 0, kz: 0 });
for (const [x, z] of [[-380, -220], [-460, -300], [-400, -305], [-450, -215], [-350, -260], [-485, -260], [122, -300], [182, -302]]) NIN.push({ hx: x, hz: z, x, z, hp: 3, cool: 2, ph: Math.random() * 6.28, dead: 0, ang: 0, aggro: false, said: false, kx: 0, kz: 0 });
const shuMat = new THREE.MeshBasicMaterial({ color: 0xdfe6f4, side: THREE.DoubleSide });
function shuriken(x, y, z, ux, uz) { const sp = new THREE.Mesh(shuG, shuMat); sp.scale.setScalar(1.1); sp.position.set(x, y, z); sp.rotation.x = Math.PI / 2; scene.add(sp); SHU.push({ sp, vx: ux * 21, vz: uz * 21, life: 2.6 }); if (AC) sfx(900, 500, .12, .1, 'square'); }
let combo = 0, comboT = -9;
function comboFx(n) { if (st.t - comboT < 1.6) combo += n; else combo = n; comboT = st.t; if (combo >= 3) { st.score += combo * 5; if (combo % 3 === 0) { toast('🔥 كومبو ×' + combo); burst(st.x + fwd.x * 2, st.y + 2, st.z + fwd.z * 2, 18); } } }
function hitSAM() {
  let n = 0;
  for (const s of SAM) { if (s.dead > 0) continue; const dx = s.x - st.x, dz = s.z - st.z, d = Math.hypot(dx, dz); if (d < 3.8 * ATKR() && (dx * fwd.x + dz * fwd.z) > -.3 * d) { s.hp--; n++; s.duel = true; s.kx = dx / (d || 1) * 4; s.kz = dz / (d || 1) * 4; burst(s.x, st.y + 1.5, s.z, 14); if (s.hp <= 0) { s.dead = 90; s.duel = false; burst(s.x, st.y + 1, s.z, 46); st.score += 60; QP2.sam = (QP2.sam | 0) + 1; saveQ2(); toast('⚔️ مبارزة شريفة! +60'); petalChime(); if (Math.random() < .5) spawnOrb(s.x, s.z); } } }
  if (n) comboFx(n); return n;
}
function hitNIN() {
  let n = 0;
  for (const s of NIN) { if (s.dead > 0) continue; const dx = s.x - st.x, dz = s.z - st.z, d = Math.hypot(dx, dz); if (d < 3.8 * ATKR() && (dx * fwd.x + dz * fwd.z) > -.3 * d) { s.hp--; n++; s.aggro = true; s.kx = dx / (d || 1) * 5; s.kz = dz / (d || 1) * 5; burst(s.x, st.y + 1.4, s.z, 14);
    if (s.hp <= 0) { s.dead = 120; s.aggro = false; burst(s.x, st.y + 1, s.z, 46); st.score += 50; QP2.nin = (QP2.nin | 0) + 1; saveQ2(); toast('🥷 هزمت نينجا! +50'); petalChime(); if (Math.random() < .5) spawnOrb(s.x, s.z); }
    else if (Math.random() < .45) { burst(s.x, st.y + 1.2, s.z, 22); const a = Math.random() * 6.28, c = collide(st.x + Math.cos(a) * 9, st.z + Math.sin(a) * 9, .7); if (height(c[0], c[1]) > -1) { s.x = c[0]; s.z = c[1]; } if (AC) sfx(300, 90, .25, .15, 'sine'); } } }
  if (n) comboFx(n); return n;
}
function samNinTick(dt) {
  for (let i = 0; i < SAM.length; i++) {
    const s = SAM[i]; let sc = 1.1;
    if (s.dead > 0) { s.dead -= dt; sc = 0; if (s.dead <= 0) { s.hp = 5; s.duel = false; s.met = false; s.x = s.hx; s.z = s.hz; } }
    else {
      const dx = st.x - s.x, dz = st.z - s.z, d = Math.hypot(dx, dz), near = st.mode === 'walk' && !sailing && d < 60;
      if (s.duel && near) {
        battle = true; s.ang = Math.atan2(-dx, -dz);
        if (d > 2.4) { const c = collide(s.x + dx / d * 7 * dt + s.kx * dt, s.z + dz / d * 7 * dt + s.kz * dt, .7); s.x = c[0]; s.z = c[1]; }
        else { s.cool -= dt; if (s.cool < .45 && s.cool + dt >= .45) burst(s.x, 3.2, s.z, 10); if (s.cool <= 0) { s.cool = 1.6; hurt(7); clash(); } }
        s.kx *= .9; s.kz *= .9;
      } else {
        s.duel = false;
        if (st.mode === 'walk' && !sailing && d < 5 && !s.met) { s.met = true; toast('⚔️ ساموراي: «شرّفني بالمبارزة».. اضرب للبدء'); }
        if (d < 7 && st.mode === 'walk') s.ang = Math.atan2(-dx, -dz);
        else { s.x = lerp(s.x, s.hx + Math.sin(st.t * .4 + s.ph) * 3, .02); s.z = lerp(s.z, s.hz + Math.cos(st.t * .3 + s.ph) * 2, .02); s.ang = Math.PI + Math.sin(st.t * .4 + s.ph) * .4; if (d > 12) s.met = false; }
      }
    }
    Q.setFromEuler(E.set(0, s.ang, 0)); M.compose(V3.set(s.x, Math.max(height(s.x, s.z), 0), s.z), Q, Sc.set(sc, sc, sc)); samM.setMatrixAt(i, M);
  }
  samM.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < NIN.length; i++) {
    const n = NIN[i]; let sc = 1.05;
    if (n.dead > 0) { n.dead -= dt; sc = 0; if (n.dead <= 0) { n.hp = 3; n.aggro = false; n.said = false; n.x = n.hx; n.z = n.hz; } }
    else {
      const dx = st.x - n.x, dz = st.z - n.z, d = Math.hypot(dx, dz), walk = st.mode === 'walk' && !sailing;
      if (walk && d < 45) { if (!n.said) { n.said = true; toast('🥷 نينجا من الظلال!'); } n.aggro = true; } else if (d > 90) n.aggro = false;
      if (n.aggro && walk) {
        battle = true; n.ang = Math.atan2(-dx, -dz);
        const want = 11; if (d > want + 2) { const c = collide(n.x + dx / d * 9 * dt + n.kx * dt, n.z + dz / d * 9 * dt + n.kz * dt, .7); n.x = c[0]; n.z = c[1]; } else if (d < want - 3) { const c = collide(n.x - dx / d * 6 * dt, n.z - dz / d * 6 * dt, .7); n.x = c[0]; n.z = c[1]; }
        n.cool -= dt; if (d < 2.2 && n.cool <= 0) { n.cool = 1.3; hurt(6); clash(); } else if (d >= 4 && d < 32 && n.cool <= 0) { n.cool = 2.8 + Math.random() * 1.2; shuriken(n.x, st.y + 1.6, n.z, dx / d, dz / d); }
        n.kx *= .9; n.kz *= .9;
      } else { n.ang = Math.sin(st.t * .5 + n.ph); }
    }
    Q.setFromEuler(E.set(0, n.ang, 0)); M.compose(V3.set(n.x, Math.max(height(n.x, n.z), 0), n.z), Q, Sc.set(sc, sc, sc)); ninM.setMatrixAt(i, M);
  }
  ninM.instanceMatrix.needsUpdate = true;
  for (let i = SHU.length - 1; i >= 0; i--) {
    const h = SHU[i]; h.life -= dt; const p = h.sp.position; p.x += h.vx * dt; p.z += h.vz * dt; p.y = st.y + 1.6; h.sp.rotation.z = st.t * 25; emit(p.x, p.y, p.z, 0, 0, 0, .35, 1.6);
    if (Math.hypot(p.x - st.x, p.z - st.z) < 1.3 && st.mode === 'walk') { hurt(4.5); burst(p.x, p.y, p.z, 8); h.life = 0; }
    if (h.life <= 0) { scene.remove(h.sp); SHU.splice(i, 1); }
  }
}

// ===== v18: grass tufts around the player, dojo gate/lanterns/banners =====
const GN = 2600, grassG = mergeCol([0, 1, 2].map(k => { const g = new THREE.ConeGeometry(.1, .75 + k * .12, 3); g.rotateY(k * 1.05); g.translate((k - 1) * .09, (.75 + k * .12) / 2, (k % 2 - .5) * .1); g.rotateZ((k - 1) * .12); return [g, 0xffffff]; }));
grassG.deleteAttribute('color');
const grassM = new THREE.InstancedMesh(grassG, new THREE.MeshLambertMaterial({ color: 0xffffff }), GN); grassM.frustumCulled = false; grassM.count = 0; scene.add(grassM);
const gRx = new Float32Array(GN), gRz = new Float32Array(GN), gRs = new Float32Array(GN); for (let i = 0; i < GN; i++) { gRx[i] = Math.random(); gRz[i] = Math.random(); gRs[i] = .7 + Math.random() * .9; grassM.setColorAt(i, cc.setHex([0x7a8a3a, 0x8a9a46, 0x6a7a34, 0x9aa050, 0xb0a44a][i % 5]).multiplyScalar(.8 + Math.random() * .35)); }
let gLastX = 1e9, gLastZ = 1e9;
function grassTick() {
  const on = quality !== 'low' && st.mode === 'walk' && !sailing; grassM.visible = on; if (!on) return;
  grassM.count = quality === 'high' ? GN : 1500;
  if (Math.hypot(st.x - gLastX, st.z - gLastZ) < 4) return; gLastX = st.x; gLastZ = st.z; const S = 70;
  for (let i = 0; i < grassM.count; i++) {
    const ox = gRx[i] * S, oz = gRz[i] * S; const x = ox + S * Math.round((st.x - ox) / S), z = oz + S * Math.round((st.z - oz) / S), y = height(x, z);
    const s = (y < .4 || y > 14 || distEq(x, z) < 6) ? 0 : gRs[i]; Q.setFromEuler(E.set(0, gRx[i] * 6.28, 0)); M.compose(V3.set(x, y - .05, z), Q, Sc.set(s, s, s)); grassM.setMatrixAt(i, M);
  }
  grassM.instanceMatrix.needsUpdate = true;
}
{ const parts = [], add = (g, hex, x, z) => { x += -150; z += -90; g.translate(x, height(x, z), z); parts.push([g, hex]); };
  const b = (w, h, d, y) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
  const tx = -150, tz = -112;
  add(b(.7, 7, .7, 3.5), 0xc43a2e, tx - 3.4, tz); add(b(.7, 7, .7, 3.5), 0xc43a2e, tx + 3.4, tz);
  add(b(9.6, .7, .9, 6.8), 0x1c1c26, tx, tz); add(b(8, .5, .6, 5.4), 0xc43a2e, tx, tz); add(b(.6, 1.4, .6, 6.1), 0xc43a2e, tx, tz);
  for (const [lx, lz] of [[-176, -62], [-124, -62], [-176, -28], [-124, -28], [-163, -100], [-137, -100]]) { add(b(.9, 1.2, .9, .6), 0x8a8478, lx, lz); add(b(1.3, .9, 1.3, 1.65), 0xa09a8c, lx, lz); add(b(.7, .6, .7, 1.7), 0xffc060, lx, lz); add(b(1.7, .25, 1.7, 2.2), 0x6a6458, lx, lz); }
  for (const [fx, fz, col] of [[-182, -88, 0xc41f2a], [-118, -88, 0xf4f0e6], [-182, -34, 0xf4f0e6], [-118, -34, 0xc41f2a]]) { add(b(.2, 9, .2, 4.5), 0x3a2a1a, fx, fz); add(b(.06, 6, 1.5, 5.6).translate(0, 0, .85), col, fx, fz); }
  const dm = new THREE.Mesh(mergeCol(parts), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x201004 })); dm.castShadow = true; scene.add(dm); window.__dojo = dm; }

// ===== v21: Japanese atmosphere: falling sakura petals, big sakura trees, bamboo, Fuji-like mountain =====
const PTN = 300, ptM = new THREE.InstancedMesh(new THREE.PlaneGeometry(.34, .22), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: true }), PTN); ptM.frustumCulled = false; ptM.count = 0; scene.add(ptM);
const PTC = [0xffc4d6, 0xffd8e4, 0xf7a8c0, 0xffe6d4, 0xfdd3e2];
const ptS = []; for (let i = 0; i < PTN; i++) ptS.push({ x: Math.random(), y: Math.random(), z: Math.random(), v: .8 + Math.random() * 1.1, p: Math.random() * 6.28, r: Math.random() * 6.28, sc: .65 + Math.random() * 1.05, c: PTC[i % PTC.length] });
{ const _c = new THREE.Color(); for (let i = 0; i < PTN; i++) ptM.setColorAt(i, _c.setHex(ptS[i].c)); if (ptM.instanceColor) ptM.instanceColor.needsUpdate = true; }
const ptO = new THREE.Object3D(); let ptT = 0;
// near-field petal layer: a few big flat petals drifting past the camera (poster silhouettes)
const pnGeo = (() => { const g0 = new THREE.PlaneGeometry(.95, .62, 3, 1); const pa = g0.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setZ(i, -x * x * .55); } g0.computeVertexNormals();
  const cc2 = []; for (let i = 0; i < pa.count; i++) { const k = .74 + .26 * (pa.getX(i) / .475 * .5 + .5); cc2.push(k, k, k); }
  g0.setAttribute('color', new THREE.Float32BufferAttribute(cc2, 3)); return g0; })();
let _pnPv = null;
const PNN = 34, pnM = new THREE.InstancedMesh(pnGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, emissive: 0x4a2030, emissiveIntensity: .6, fog: true }), PNN); pnM.frustumCulled = false; scene.add(pnM);
const pnS = []; for (let i = 0; i < PNN; i++) pnS.push({ x: Math.random(), y: Math.random(), z: Math.random(), v: 1.0 + Math.random() * .9, p: Math.random() * 6.28, r: Math.random() * 6.28, sc: .6 + Math.random() * .9, c: PTC[(i * 3) % PTC.length] });
{ const _c2 = new THREE.Color(); for (let i = 0; i < PNN; i++) pnM.setColorAt(i, _c2.setHex(pnS[i].c)); if (pnM.instanceColor) pnM.instanceColor.needsUpdate = true; }

// === birds: a slow flock circling over the city (living-world layer) ===
const BIRD_N = 26;
const birdGeo = (() => {
  const a = new THREE.BoxGeometry(5.2, .36, 1.0); a.translate(2.6, 0, 0); a.rotateZ(0.42);
  const b = new THREE.BoxGeometry(5.2, .36, 1.0); b.translate(-2.6, 0, 0); b.rotateZ(-0.42);
  const pos = [], nor = [];
  for (const g0 of [a, b]) { const g = g0.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return m;
})();
const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshBasicMaterial({ color: 0x2a2233 }), BIRD_N);
birds.frustumCulled = false; scene.add(birds);
const birdD = [];
for (let i = 0; i < BIRD_N; i++) birdD.push({ a: R() * 6.28, r: 200 + R() * 210, h: 88 + R() * 110, sp: .07 + R() * .07, ph: R() * 6.28, fl: 2.4 + R() * 1.6 });
const _bm = new THREE.Matrix4(), _bv = new THREE.Vector3(), _be = new THREE.Euler(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3();
function birdTick(t) {
  const on = quality === 'low' ? 16 : BIRD_N;
  birds.count = on;
  for (let i = 0; i < on; i++) {
    const b = birdD[i];
    const ang = b.a + t * b.sp;
    const x = Math.cos(ang) * b.r + Math.sin(t * .5 + b.ph) * 12;
    const z = Math.sin(ang) * b.r + Math.cos(t * .4 + b.ph) * 12;
    const y = b.h + Math.sin(t * .8 + b.ph) * 7;
    _be.set(0, -ang + Math.PI / 2, Math.sin(t * b.fl + b.ph) * .55);
    _bq.setFromEuler(_be);
    _bs.set(1, 1, 1);
    _bv.set(x, y, z);
    _bm.compose(_bv, _bq, _bs);
    birds.setMatrixAt(i, _bm);
  }
  birds.instanceMatrix.needsUpdate = true;
}

function petalTick(dt) {
  const n = quality === 'low' ? 90 : quality === 'mid' ? 170 : 260; ptM.count = n; if (window.__bm) window.__bm.count = Math.floor(window.__bm.userData.n * (quality === 'low' ? .3 : quality === 'mid' ? .65 : 1)); ptT += dt; const W = 70, H = 28;
  for (let i = 0; i < n; i++) { const s = ptS[i];
    const fy = ((s.y - ptT * s.v * .035) % 1 + 1) % 1, fx = ((s.x + ptT * .012) % 1 + 1) % 1;
    const x = W * (fx + Math.round((st.x / W) - fx)) + Math.sin(ptT * .9 + s.p) * 2.2, z = W * (s.z + Math.round((st.z / W) - s.z)) + Math.cos(ptT * .7 + s.p) * 2.2;
    const gy = Math.max(height(x, z), 0); const y = gy + .4 + fy * H;
    ptO.position.set(x, y, z); ptO.rotation.set(ptT * 2 + s.r, ptT * 1.4 + s.p, s.r); ptO.scale.setScalar(s.sc); ptO.updateMatrix(); ptM.setMatrixAt(i, ptO.matrix); }
  ptM.instanceMatrix.needsUpdate = true;
  const nn = quality === 'low' ? 12 : quality === 'mid' ? 24 : PNN; pnM.count = nn; const _pnP = _pnPv || (_pnPv = new THREE.Vector3());
  const W2 = 26, H2 = 15;
  for (let i = 0; i < nn; i++) { const s = pnS[i];
    const fy = ((s.y - ptT * s.v * .05) % 1 + 1) % 1, fx = ((s.x + ptT * .018) % 1 + 1) % 1;
    const x = W2 * (fx + Math.round((st.x / W2) - fx)) + Math.sin(ptT * .8 + s.p) * 1.8, z = W2 * (s.z + Math.round((st.z / W2) - s.z)) + Math.cos(ptT * .6 + s.p) * 1.8;
    const gy = Math.max(height(x, z), 0); const y = gy + 1.2 + fy * H2;
    const dxc = x - camera.position.x, dyc = y - camera.position.y, dzc = z - camera.position.z; const near = dxc * dxc + dyc * dyc + dzc * dzc < 20;
    const pv2 = _pnP.set(x, y, z).project(camera); const overHud = pv2.z < 1 && pv2.y < -.25 && Math.abs(pv2.x) < 1.2;
    ptO.position.set(x, y, z); ptO.rotation.set(ptT * 1.6 + s.r, ptT * 1.1 + s.p, s.r + Math.sin(ptT + s.p) * .5); ptO.scale.setScalar((near || overHud) ? 0 : s.sc); ptO.updateMatrix(); pnM.setMatrixAt(i, ptO.matrix); }
  pnM.instanceMatrix.needsUpdate = true;
}
{ // hero sakura trees around dojo, village and the castle approach
  const parts = [];
  const spots = [[-340, -110], [-262, -110], [-345, -190], [-255, -190], [-300, -215], [-180, -60], [-120, -60], [-620, 560], [-660, 620], [-580, 640], [-640, 520], [-30, -60], [30, -60], [-210, 40], [210, 40], [130, 70], [100, -20]];
  for (const [x, z] of spots) { const h = height(x, z); if (h < .5) continue; const k = 1 + Math.random() * .5;
    const tr = new THREE.CylinderGeometry(.5 * k, .9 * k, 6 * k, 6).translate(x, h + 3 * k, z); parts.push([tr, 0x4a3226]);
    const br = new THREE.CylinderGeometry(.25 * k, .4 * k, 4 * k, 5); br.rotateZ(.7); br.translate(x + 1.4 * k, h + 6.4 * k, z); parts.push([br, 0x4a3226]);
    const br2 = new THREE.CylinderGeometry(.25 * k, .4 * k, 4 * k, 5); br2.rotateZ(-.7); br2.translate(x - 1.4 * k, h + 6.2 * k, z + .4); parts.push([br2, 0x4a3226]);
    const TL = [[0, 8.6, 0, 4.6, 0xf09ab6], [-3.4, 7.4, 1, 3.4, 0xd4779a], [3.6, 7.6, -1, 3.6, 0xe488a4], [0, 10.6, 0, 3, 0xffdcea], [-1.5, 7, -3, 3, 0xc9668c], [2.2, 9.4, 2.4, 2.6, 0xffc2d6], [-2.6, 9.2, -2.2, 2.4, 0xe88ba8]];
    const tk = .9 + R() * .2;
    for (const [ox, oy, oz, rr, col] of TL) parts.push([new THREE.IcosahedronGeometry(rr * k, 1).translate(x + ox * k, h + oy * k, z + oz * k), new THREE.Color(col).multiplyScalar(tk).getHex()]); }
  const m = new THREE.Mesh(mergeCol(parts), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a1218 })); m.castShadow = quality !== 'low'; scene.add(m); window.__sak = m;
}
{ // bamboo groves (one instanced mesh)
  const BN2 = 900, bg = mergeCol([[new THREE.CylinderGeometry(.09, .11, 9, 5).translate(0, 4.5, 0), 0x6f9a3c], [new THREE.CylinderGeometry(.13, .13, .12, 5).translate(0, 3, 0), 0x4a6e26], [new THREE.CylinderGeometry(.13, .13, .12, 5).translate(0, 6, 0), 0x4a6e26], [new THREE.ConeGeometry(.8, .5, 4).rotateZ(1.2).translate(.5, 8.4, 0), 0x5c8a34], [new THREE.ConeGeometry(.7, .4, 4).rotateZ(-1.2).translate(-.4, 7.4, .2), 0x5c8a34]]);
  const bm = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ vertexColors: true }), BN2); let n = 0;
  for (const [cx, cz, rad] of [[-380, -150, 30], [-250, -260, 26], [-690, 480, 34], [-560, 700, 30], [260, -60, 30], [160, 200, 26], [-230, 160, 24]]) for (let t = 0; t < 400 && n < BN2; t++) { if (n >= (BN2 / 7) * ([[-380, -150], [-250, -260], [-690, 480], [-560, 700], [260, -60], [160, 200], [-230, 160]].findIndex(a => a[0] === cx) + 1)) break; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * rad, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, h = height(x, z); if (h < .6 || h > 40 || distEq(x, z) < 8) continue; const s = .8 + Math.random() * .7; Q.setFromEuler(E.set((Math.random() - .5) * .1, Math.random() * 6, (Math.random() - .5) * .1)); M.compose(V3.set(x, h - .1, z), Q, Sc.set(1, s, 1)); bm.setMatrixAt(n, M); n++; }
  bm.count = n; bm.userData.n = n; bm.castShadow = false; scene.add(bm); window.__bamboo = n; window.__bm = bm;
}
{ // far Fuji-like mountain with snow cap and a low cloud band
  const body = new THREE.ConeGeometry(520, 520, 14, 1, true); const cap = new THREE.ConeGeometry(150, 150, 14, 1, true).translate(0, 185, 0);
  const fj = new THREE.Mesh(mergeCol([[body, 0x5a6a9a], [cap, 0xf2f0ee]]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x1c1c34, side: THREE.DoubleSide })); fj.position.set(900, 200, -1720); scene.add(fj); window.__fuji = fj;
  const cl = new THREE.Mesh(new THREE.CylinderGeometry(560, 600, 24, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xf4d4e0, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false })); cl.position.set(900, 90, -1720); scene.add(cl);
}
// ===== v22: two new kingdoms (west mountains, east desert-coast), 12 named characters, ambassador quests =====
const KING = [
  { n: 'مملكة الجبل الأبيض', cx: -1000, cz: -200, wall: 0xd8d4cc, roof: 0x3a5a8a, trim: 0xe8e4f0, ruler: 'الملك كينجي', rr: 'ملك الجبال' },
  { n: 'مملكة رمال الفجر', cx: 1000, cz: 330, wall: 0xe0b878, roof: 0xb8402a, trim: 0xffd36a, ruler: 'الملكة آكيكو', rr: 'ملكة الواحة' }];
const KPOS = []; 
for (const K of KING) {
  const b = height(K.cx, K.cz), parts = [], A = (g, hex, x, y, z) => { g.translate(K.cx + x, b + y, K.cz + z); parts.push([g, hex]); };
  const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), HW = 44;
  A(bx(HW * 2 + 6, 14, HW * 2 + 6), 0x6a6258, 0, -6, 0);
  for (const s of [-1, 1]) { A(bx(HW * 2, 6, 2.4), K.wall, 0, 3, s * HW); A(bx(2.4, 6, HW * 2), K.wall, s * HW, 3, 0); A(bx(HW * 2, .6, 3), K.trim, 0, 6.2, s * HW); A(bx(3, .6, HW * 2), K.trim, s * HW, 6.2, 0); }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { A(new THREE.CylinderGeometry(3.4, 3.8, 11, 8), K.wall, sx * HW, 5.5, sz * HW); A(new THREE.ConeGeometry(5, 5, 8), K.roof, sx * HW, 13.5, sz * HW); }
  A(bx(.9, 9, .9), 0xc43a2e, -4, 4.5, HW); A(bx(.9, 9, .9), 0xc43a2e, 4, 4.5, HW); A(bx(10, 1, 1.4), 0x1c1c26, 0, 9.4, HW);
  A(bx(18, 12, 18), K.wall, 0, 6, -8);
  for (let t = 0; t < 4; t++) { A(bx(24 - t * 4, 1, 24 - t * 4), K.roof, 0, 12.6 + t * 4.2, -8); A(bx(14 - t * 3, 3.2, 14 - t * 3), K.wall, 0, 14.4 + t * 4.2, -8); }
  A(new THREE.ConeGeometry(6, 5, 4), K.roof, 0, 30, -8); A(bx(.4, 5, .4), K.trim, 0, 34, -8);
  for (const [hx, hz] of [[-26, 10], [-14, 18], [14, 18], [26, 10], [-28, -24], [28, -24], [-30, 28], [30, 28]]) { A(bx(8, 5, 8), K.wall, hx, 2.5, hz); A(new THREE.ConeGeometry(7, 4, 4).rotateY(.785), K.roof, hx, 7, hz); }
  for (const [lx, lz] of [[-8, 36], [8, 36], [-8, 8], [8, 8]]) { A(bx(.9, 2.4, .9), 0x8a8478, lx, 1.2, lz); A(bx(.7, .6, .7), 0xffc060, lx, 2.5, lz); }
  const m = new THREE.Mesh(mergeCol(parts), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x1a1008 })); m.castShadow = quality !== 'low'; scene.add(m);
  POIS.push({ n: K.n, x: K.cx, z: K.cz, r: 70 }); KPOS.push([K.cx, K.cz, b]);
}
const CHD = [ // [kingdom, role, name, title, dx, dz, robe, accent, line1, line2]
  [0, 'king', 'الملك كينجي', 'ملك الجبل الأبيض', 0, 14, 0x2a4a7a, 0xffd36a, 'أهلًا بيك يا مسافر السماء. جبالنا باردة بس قلوبنا دافية. السلام بين الممالك الأربع هو حلمي.', 'خد ختم الجبل الأبيض. لو جمعت الأختام الأربعة هيعترف بيك كل الملوك.'],
  [0, 'gen', 'الجنرال هيدكي', 'قائد الحرس', -10, 30, 0x5a1a22, 0xd0d0d8, 'حرسي حدّ الجبل. من غير سيف نظيف مفيش دخول للقلعة.', 'تعلّمت الضربة الثقيلة من شيخ قديم: اشحن واضرب مرة واحدة.'],
  [0, 'smith', 'الحدّاد تاكيو', 'صانع السيوف', 22, 26, 0x3a3a3a, 0xff8a3a, 'سيوفي بتتصنع من حديد النيزك. ما بتصدّيش أبدًا.', 'جيبلي ظل النينجا وهفضّلك حدّتك لامعة.'],
  [0, 'monk', 'الراهب سوزو', 'حارس المعبد', -22, 28, 0xc87a28, 0xf4f0e6, 'الهدوء قوّة. اتنفس قبل الضربة وهتحس بالعالم أبطأ.', 'في وقت الغروب بيبان شبح الجبل الأبيض على القمة.'],
  [0, 'merch', 'التاجر ريوتا', 'تاجر الحرير', 14, -22, 0x6a2a6a, 0xe8b84a, 'بجيب الحرير من الصحرا الشرقية. الطريق طويل بس الربح حلو.', 'قالوا إن الملكة آكيكو بتحب الشاي الأخضر. شاور عليها.'],
  [0, 'scholar', 'العالِمة ميكو', 'حارسة الكتب', -14, -22, 0x2a6a5a, 0xf4f0e6, 'الممالك الأربع كانت مملكة واحدة قبل الحرب الكبيرة. بعدها الإقطاعيين استعبدوا الفلاحين، والملك كينجي حرّرهم بالمعاهدة.', 'الشوغون الظل بيحاول يجمع الأختام ويرجّع زمن الحروب والاستعباد. اسبقه.'],
  [1, 'queen', 'الملكة آكيكو', 'ملكة رمال الفجر', 0, 14, 0x8a2a1a, 0xffd36a, 'يا مرحبًا بالمحارب الطائر! الواحة بتاعتنا بتسقي نص الجزيرة.', 'خد ختم رمال الفجر. بس خلي بالك من رمال الليل.'],
  [1, 'gen', 'القائدة أسوكا', 'قائدة الحرس', -10, 30, 0x7a2a12, 0xd0d0d8, 'سيفي أخف من ريشة وأسرع من الريح.', 'كل ما تتحدى ساموراي بشرف كل ما الناس بتحترمك.'],
  [1, 'smith', 'الحدّادة نانا', 'صانعة الدروع', 22, 26, 0x4a2a1a, 0xff8a3a, 'دروعي بتقاوم أي شوريكن. جرّب تتفادى وتضرب.', 'الإرادة أقوى من الحديد.'],
  [1, 'monk', 'الشيخة هانا', 'حكيمة الواحة', -22, 28, 0x7a4a9a, 0xf4f0e6, 'الكرة الخضرا بتشفي جروحك. دايمًا في ساموراي بيقع منه أمل.', 'الحكمة إنك تقف وقت المعركة وتستنى فرصتك.'],
  [1, 'merch', 'التاجر كاي', 'بائع التوابل', 14, -22, 0x2a6a8a, 0xe8b84a, 'بتوابلي بتشم ريحة الغروب نفسه.', 'مفيش رحلة من غير خريطة. وخريطتي بقرش.'],
  [1, 'scholar', 'الفلكي يوكي', 'راصد النجوم', -14, -22, 0x1a2a5a, 0xf4f0e6, 'جدّتي كانت من العبيد في زمن الحرب، والملكة آكيكو أصدرت قانون الحرية. الذاكرة مش للانتقام، للتعلّم.', 'نجوم السما بتقول إن الختم الرابع عند الملكة ميزوكي.']];
const ROLEGEO = {}; const mkRole = (r, robe) => {
  const hat = r === 'king' || r === 'queen' ? [new THREE.CylinderGeometry(.34, .3, .26, 8).translate(0, 2.15, 0), 0xffd36a] : r === 'gen' ? [new THREE.ConeGeometry(.55, .5, 8).translate(0, 2.15, 0), 0x2a2a34] : r === 'monk' ? [new THREE.SphereGeometry(.27, 6, 4).translate(0, 1.93, 0), 0xf0d4b0] : r === 'merch' ? [new THREE.ConeGeometry(.6, .4, 8).translate(0, 2.12, 0), 0xd8b050] : r === 'smith' ? [new THREE.BoxGeometry(.6, .12, .4).translate(0, 1.96, 0), 0x303030] : [new THREE.BoxGeometry(.5, .14, .4).translate(0, 2.05, 0), 0x20202c];
  return mergeCol([[new THREE.ConeGeometry(.64, 1.75, 8, 1, true).translate(0, .88, 0), robe], [new THREE.BoxGeometry(.5, .16, .36).translate(0, 1.2, 0), 0xe8d8a0], [new THREE.SphereGeometry(.28, 8, 6).translate(0, 1.88, 0), 0xe8b08a], hat, [new THREE.BoxGeometry(.08, .08, .08).translate(-.09, 1.9, .25), 0x201010], [new THREE.BoxGeometry(.08, .08, .08).translate(.09, 1.9, .25), 0x201010]]);
};
const CHM = CHD.map(d => { const m = new THREE.Mesh(mkRole(d[1], d[6]), new THREE.MeshLambertMaterial({ vertexColors: true })); const kp = KPOS[d[0]]; m.position.set(kp[0] + d[4], kp[2] + .1, kp[1] + d[5]); m.scale.setScalar(1.25); m.userData.base = m.position.y; scene.add(m);
  const acc = new THREE.Mesh(new THREE.TorusGeometry(.62, .06, 5, 12), new THREE.MeshBasicMaterial({ color: d[7] })); acc.rotation.x = Math.PI / 2; acc.position.y = 1.2; m.add(acc); return m; });
QP2.ch = QP2.ch || []; QP2.amb = QP2.amb || [];
QD.push({ n: 'سفير الممالك', d: 'قابل حكّام الممالك الثلاث (الملك كينجي، الملكة آكيكو، الملكة ميزوكي)', goal: 3, k: 'ambN', xp: 900, cos: 9 }, { n: 'صديق الغرباء', d: 'كلّم كل شخصيات المملكتين الجديدتين (12 شخصية)', goal: 12, k: 'chN', xp: 800, cos: 10 });
COS.push(['عباءة الجبل الأبيض', 0xdce4f4], ['عباءة رمال الفجر', 0xd8884a]);
Object.defineProperty(QP2, 'ambN', { get() { return this.amb.length; }, enumerable: false, configurable: true });
Object.defineProperty(QP2, 'chN', { get() { return this.ch.length; }, enumerable: false, configurable: true });
let chNear = -1;
function chTick(dt) {
  chNear = -1; let bd = 36;
  for (let i = 0; i < CHM.length; i++) { const m = CHM[i], dx = m.position.x - st.x, dz = m.position.z - st.z, d2 = dx * dx + dz * dz; if (d2 < 120 * 120) { m.rotation.y = Math.atan2(dx, dz) * (d2 < 20 * 20 ? 1 : 0) + Math.sin(st.t * .7 + i) * .15; m.position.y = m.userData.base + Math.abs(Math.sin(st.t * 1.6 + i)) * .04; } if (st.mode === 'walk' && d2 < bd) { bd = d2; chNear = i; } }
  if (chNear >= 0) $('bTalk').classList.add('on');
}
function chTalk() {
  if (st.mode !== 'walk' || chNear < 0) return false; const i = chNear, d = CHD[i], seen = QP2.ch.includes(i);
  if (!seen) { QP2.ch.push(i); st.score += 15; }
  const flip = (QP2._tk = (QP2._tk | 0) + 1) % 2; let line = flip ? d[8] : d[9];
  if (d[1] === 'king' || d[1] === 'queen') { const id = d[1] === 'king' ? 'kinji' : 'akiko'; if (!QP2.amb.includes(id)) { QP2.amb.push(id); toast('🤝 قابلت ' + d[2] + ' (ختم ' + QP2.amb.length + '/3)'); st.score += 100; } }
  $('dlg').innerHTML = '<b>' + d[2] + '</b> <small>(' + d[3] + ')</small><div>' + line + '</div>'; $('dlg').style.display = 'block'; dlgT = 5; if (AC) sfx(660, 880, .3, .08, 'triangle'); saveQ2(); return true;
}
// ===== v23: day/night cycle, four seasons, animals (deer, cranes, fireflies), history lines =====
const DAYLEN = 7200, SEAS = [['ربيع', 0xffffff, 0x000000, 0xffc4d6, .9], ['صيف', 0xa8e890, 0x000000, 0xcfe890, 1], ['خريف', 0xffa458, 0x000000, 0xe8742a, 1.2], ['شتاء', 0xdfe8ff, 0x606878, 0xffffff, 1.5]];
let seasonI = 0, tod = 0.02, todFreeze = false, year = 0, dayAcc = 0, famine = false; try { const j = JSON.parse(localStorage.getItem('sakura-clock') || 'null'); if (j) { tod = +j.tod || .02; seasonI = (j.s | 0) % 4; year = j.y | 0; dayAcc = +j.d || 0; } } catch (e) { } let baseHemi = hemi.intensity, baseSun = sun.intensity, baseFill = fill.intensity;
const nOv = document.createElement('div'); nOv.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:rgba(8,16,56,0);transition:none'; const stars = document.createElement('canvas'); stars.width = 512; stars.height = 256; stars.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:55%;pointer-events:none;opacity:0';
{ const c = stars.getContext('2d'); for (let i = 0; i < 160; i++) { c.fillStyle = 'rgba(255,255,255,' + (.3 + Math.random() * .7) + ')'; const r = Math.random() < .12 ? 1.6 : .8; c.fillRect(Math.random() * 512, Math.random() * 256, r, r); } }
const cv0 = document.getElementById('c'); cv0.after(nOv); nOv.after(stars);
const tInfo = document.createElement('div'); tInfo.style.cssText = 'position:absolute;top:calc(88px + env(safe-area-inset-top));right:12px;font:700 12px sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;direction:rtl'; document.body.appendChild(tInfo);
function mkB(txt, left) { const b = document.createElement('div'); b.className = 'btn'; b.style.cssText = 'top:calc(46px + env(safe-area-inset-top));right:calc(' + left + 'px + env(safe-area-inset-right));width:34px;height:34px;border-radius:17px;font-size:11px;padding:0;line-height:34px;text-align:center'; b.textContent = txt; document.body.appendChild(b); return b; }
const bSea = mkB('فصل', 122), bTod = mkB('وقت', 84);
function applySeason() {
  const S = SEAS[seasonI]; const tm = treesMesh.material; tm.color.setHex(S[1]); tm.emissive.setHex(S[2]); tm.needsUpdate = true;
  window.__sak && window.__sak.material.color.setHex(S[1]); if (window.__sak) window.__sak.material.emissive.setHex(seasonI === 3 ? 0x505860 : 0x2a1218);
  ptM.material.color.setHex(S[3]); pineMesh.material.color.setHex(seasonI === 3 ? 0xdfe8f4 : seasonI === 2 ? 0xd8c8a8 : 0xffffff);
  window.__seasonFall = S[4];
}
function nextSeason() { seasonI = (seasonI + 1) % 4; if (seasonI === 0) year++; dayAcc = 0; applySeason(); toast(SEAS[seasonI][0]); if (typeof worldSeason === 'function') worldSeason(); }
bSea.addEventListener('pointerdown', e => { e.preventDefault(); nextSeason(); });
bTod.addEventListener('pointerdown', e => { e.preventDefault(); tod = (tod + .25) % 1; toast(todName()); });
const todName = () => tod < .35 ? 'غروب' : tod < .5 ? 'مساء' : tod < .9 ? 'ليل' : 'فجر';
let FOG0 = FOG.clone(), FOGN = new THREE.Color(0x14183a), FOGD = new THREE.Color(0xe8b0a0);
let lastDay = 0; var chTalk_;
function dayTick(dt) {
  if (!todFreeze) tod = (tod + dt / DAYLEN) % 1;
  if (!todFreeze) dayAcc += dt; if (dayAcc >= DAYLEN * 2) { dayAcc = 0; nextSeason(); } if (gameFrame % 300 === 0) { try { localStorage.setItem('sakura-clock', JSON.stringify({ tod, s: seasonI, y: year, d: dayAcc })); } catch (e) { } }
  // darkness: 0 at sunset-day, 1 deep night (p .55-.8), back to 0 through dawn (p .9-1)
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const n = sm(.35, .55, tod) * (1 - sm(.82, .98, tod)), dawn = sm(.8, .9, tod) * (1 - sm(.92, 1, tod));
  hemi.intensity = baseHemi * (1 - n * .62); sun.intensity = baseSun * (1 - n * .8); fill.intensity = baseFill * (1 - n * .6);
  scene.fog.color.copy(FOG0).lerp(FOGN, n * .85).lerp(FOGD, dawn * .4);
  nOv.style.background = n > .01 || dawn > .01 ? 'rgba(' + Math.round(8 + dawn * 240) + ',' + Math.round(16 + dawn * 130) + ',' + Math.round(56 + dawn * 80) + ',' + (n * .6 + dawn * .12).toFixed(3) + ')' : 'transparent';
  stars.style.opacity = Math.max(0, n - .25).toFixed(2); sunSprite.visible = n < .6;
  window.__night = n; if (gameFrame % 20 === 0) tInfo.textContent = SEAS[seasonI][0] + ' · ' + todName() + (famine ? ' · ⚠️ مجاعة' : '') + (warOn ? ' · ⚔️ حرب' : '');
}
// ---- animals
const deerG = mergeCol([[new THREE.BoxGeometry(.9, .8, 1.9).translate(0, 1.25, 0), 0xb8803c], [new THREE.BoxGeometry(.28, 1.0, .3).translate(-.3, .5, .7), 0x9a6a30], [new THREE.BoxGeometry(.28, 1.0, .3).translate(.3, .5, .7), 0x9a6a30], [new THREE.BoxGeometry(.28, 1.0, .3).translate(-.3, .5, -.7), 0x9a6a30], [new THREE.BoxGeometry(.28, 1.0, .3).translate(.3, .5, -.7), 0x9a6a30], [new THREE.BoxGeometry(.38, .9, .4).translate(0, 1.95, 1.1).rotateX(-.0), 0xb8803c], [new THREE.BoxGeometry(.4, .4, .6).translate(0, 2.4, 1.35), 0xc48c48], [new THREE.BoxGeometry(.05, .7, .05).translate(-.12, 2.9, 1.25), 0x4a3020], [new THREE.BoxGeometry(.05, .7, .05).translate(.12, 2.9, 1.25), 0x4a3020], [new THREE.BoxGeometry(.3, .25, .2).translate(0, 1.3, -1.0), 0xf4ece0]]);
const DN = 18, deerM = new THREE.InstancedMesh(deerG, new THREE.MeshLambertMaterial({ vertexColors: true }), DN); deerM.frustumCulled = false; deerM.castShadow = quality !== 'low'; scene.add(deerM);
const DEER = []; for (const [cx, cz] of [[-420, -60], [-560, 520], [330, -260], [-150, 330], [120, 420], [560, 160]]) for (let k = 0; k < 3; k++) { const x = cx + (Math.random() - .5) * 40, z = cz + (Math.random() - .5) * 40; DEER.push({ x, z, hx: cx, hz: cz, a: Math.random() * 6.28, sp: 0, t: Math.random() * 4, ph: Math.random() * 6 }); }
function deerTick(dt) {
  const on = quality !== 'low' ? DN : 6;
  for (let i = 0; i < DN; i++) { const d = DEER[i]; let sc = i < on ? 1.1 : 0; const dx = d.x - st.x, dz = d.z - st.z, dd = Math.hypot(dx, dz);
    if (dd < 14 && st.mode === 'walk' && !sailing) { d.a = Math.atan2(dx, dz); d.sp = 9; } else { d.t -= dt; if (d.t <= 0) { d.t = 2 + Math.random() * 4; d.sp = Math.random() < .5 ? 0 : 1.2; d.a += (Math.random() - .5) * 2; if (Math.hypot(d.x - d.hx, d.z - d.hz) > 45) d.a = Math.atan2(d.hx - d.x, d.hz - d.z); } if (d.sp > 1.3) d.sp *= .95; }
    const nx = d.x + Math.sin(d.a) * d.sp * dt, nz = d.z + Math.cos(d.a) * d.sp * dt; if (height(nx, nz) > .8) { d.x = nx; d.z = nz; } else d.a += 2;
    const y = height(d.x, d.z) + Math.abs(Math.sin(st.t * (d.sp > 3 ? 9 : 4) + d.ph)) * (d.sp > .2 ? .12 : 0); Q.setFromEuler(E.set(0, d.a, 0)); M.compose(V3.set(d.x, y, d.z), Q, Sc.set(sc, sc, sc)); deerM.setMatrixAt(i, M); }
  deerM.instanceMatrix.needsUpdate = true;
}
const CRN = 16, craneG = mergeCol([[new THREE.BoxGeometry(.3, .3, 1.4), 0xf4f4f8], [new THREE.BoxGeometry(.12, .12, .8).translate(0, .15, 1.0), 0xf0f0f4], [new THREE.BoxGeometry(.1, .1, .3).translate(0, .2, 1.5), 0xc43a2e], [new THREE.BoxGeometry(2.8, .06, .8), 0xe8e8f0], [new THREE.BoxGeometry(.9, .06, .5).translate(0, .02, -.9), 0x22222a]]);
const craneM = new THREE.InstancedMesh(craneG, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x303038 }), CRN); craneM.frustumCulled = false; scene.add(craneM);
const CRA = []; for (let i = 0; i < CRN; i++) { const g = i % 4; CRA.push({ cx: [[-80, 40], [-600, 560], [700, -500], [140, 1100]][g][0], cz: [[-80, 40], [-600, 560], [700, -500], [140, 1100]][g][1], r: 60 + Math.random() * 60, w: .12 + Math.random() * .1, p: Math.random() * 6.28, y: 60 + Math.random() * 50 }); }
function craneTick(dt) {
  for (let i = 0; i < CRN; i++) { const c = CRA[i], a = c.p + st.t * c.w; const x = c.cx + Math.cos(a) * c.r, z = c.cz + Math.sin(a) * c.r, y = c.y + Math.sin(st.t * .5 + c.p) * 4; const yaw = -a + Math.PI; Q.setFromEuler(E.set(0, yaw, Math.sin(st.t * 6 + c.p) * .35)); M.compose(V3.set(x, y, z), Q, Sc.set(1.6, 1.6, 1.6)); craneM.setMatrixAt(i, M); }
  craneM.instanceMatrix.needsUpdate = true; craneM.visible = quality !== 'low' || true;
}
const FFN = 90, ffM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.14), new THREE.MeshBasicMaterial({ color: 0xd8ff6a, fog: false }), FFN); ffM.frustumCulled = false; ffM.count = 0; scene.add(ffM);
const ffS = []; for (let i = 0; i < FFN; i++) ffS.push({ x: Math.random() * 60, z: Math.random() * 60, y: .6 + Math.random() * 3, p: Math.random() * 6.28 });
function ffTick(dt) {
  const n = window.__night || 0; const cnt = n > .45 && st.mode === 'walk' && !sailing && seasonI !== 3 ? (quality === 'low' ? 30 : FFN) : 0; ffM.count = cnt; if (!cnt) return;
  for (let i = 0; i < cnt; i++) { const f = ffS[i]; const bx = f.x + 60 * Math.round((st.x - f.x) / 60), bz = f.z + 60 * Math.round((st.z - f.z) / 60); const x = bx + Math.sin(st.t * .6 + f.p) * 3, z = bz + Math.cos(st.t * .5 + f.p) * 3, h = height(x, z); if (h < .5) { Q.identity(); M.compose(V3.set(0, -50, 0), Q, Sc.set(0, 0, 0)); } else { Q.identity(); const s = .6 + Math.sin(st.t * 3 + f.p) * .5; M.compose(V3.set(x, h + f.y + Math.sin(st.t + f.p), z), Q, Sc.set(s, s, s)); } ffM.setMatrixAt(i, M); }
  ffM.instanceMatrix.needsUpdate = true;
}
applySeason();
// ===== v24: hours-long day, crops/flowers by season, famine, war between kingdoms, shogun and nobles, more animals =====
const KSTAT = { w: KPOS[0], e: KPOS[1] };
function addChar(d) { const m = new THREE.Mesh(mkRole(d[1], d[6]), new THREE.MeshLambertMaterial({ vertexColors: true })); const kp = KPOS[d[0]]; m.position.set(kp[0] + d[4], kp[2] + .1, kp[1] + d[5]); m.scale.setScalar(1.1); m.userData.base = m.position.y; scene.add(m); const acc = new THREE.Mesh(new THREE.TorusGeometry(.62, .06, 5, 12), new THREE.MeshBasicMaterial({ color: d[7] })); acc.rotation.x = Math.PI / 2; acc.position.y = 1.2; m.add(acc); CHD.push(d); CHM.push(m); }
for (const d of [
  [0, 'gen', 'الشوغون ياسوهيرو', 'شوغون الممالك', 10, 6, 0x1a1426, 0xc43a2e, 'أنا الشوغون. السيف بيحمي السلام، بس السلام اللي بيتبني بالخوف مش سلام.', 'الحرب بين الجبل الأبيض ورمال الفجر على حدود السهل الشمالي مش حربي. حاول توقفها.', 'المجاعة بتخلّي الناس تسرق وتحارب. فتحت مخازن الأرز لأول مرة.'],
  [0, 'scholar', 'الدايميو ريكو', 'سيد الأرض', -10, 6, 0x5a2a3a, 0xe8b84a, 'فلاحيني بيشتغلوا بالأجرة مش بالسخرة. ده الفرق اللي كتبه الملك كينجي.', 'النبيل اللي ما بيحميش اللي تحته ما يستاهلش الاسم.', 'المحصول ضعيف. هقسّم مخزوني على الفلاحين.'],
  [0, 'monk', 'الفلاح جيرو', 'فلاح', 6, 40, 0x8a6a3a, 0xf0d4b0, 'الأرز بيتزرع في الربيع وبيتحصد في الخريف. الصيف سقي وصبر.', 'بحب الأرض. هي اللي علّمتني الصبر.', 'مفيش أرز السنة دي والعيال جعانة. لو لقيت شكاير أرز في الحقول وزّعها.'],
  [1, 'scholar', 'الدايميو هاروكا', 'سيدة الأرض', 10, 6, 0x7a2a5a, 0xe8b84a, 'الواحة اتبنت بمعاهدة المياه. كل قرية ليها دورها في السقي.', 'الحرب مع الجبل الأبيض بدأت على بئر ميّه. الميّه أغلى من الذهب.', 'جفّ البئر الشمالي. الجفاف بيشعل الحروب.'],
  [1, 'merch', 'السيد تاكيرو', 'نبيل ومستشار', -10, 6, 0x2a3a6a, 0xe8b84a, 'النبيل الحقيقي بيخدم، مش بيتخدم.', 'الحرب لعبة الكبار والفقراء بيدفعوا تمنها.', 'الأسعار غليت والناس بتبيع بيوتها عشان رغيف.'],
  [1, 'monk', 'الفلاحة ساكي', 'فلاحة', -6, 40, 0x9a6a4a, 0xf0d4b0, 'الورد بيطلع قبل الأرز. لو شفت الزهور يبقى الأرز قريب.', 'بنات القرية بيعملوا أكليل زهور في الربيع.', 'الحصاد فاسد. بنقسم الأرز حبة حبة.']]) addChar(d);
QP2.nob = QP2.nob || []; QP2.war = QP2.war | 0; QP2.aid = QP2.aid | 0;
Object.defineProperty(QP2, 'nobN', { get() { return this.nob.length; }, enumerable: false, configurable: true });
QD.push({ n: 'ميزان الإقطاع', d: 'قابل الشوغون والدايميو (3)', goal: 3, k: 'nobN', xp: 900, cos: 11 }, { n: 'وسيط السلام', d: 'اهزم 6 جنود في ساحة الحرب الشمالية', goal: 6, k: 'war', xp: 900, cos: 12 }, { n: 'مُغيث الجائعين', d: 'اجمع 3 شكاير أرز وقت المجاعة', goal: 3, k: 'aid', xp: 800, cos: 13 });
COS.push(['عباءة الإقطاع', 0x5a2a3a], ['عباءة السلام', 0x2a8a6a], ['عباءة الحصاد', 0xd8b040]);
// chTalk override: famine lines + nobles quest
const _chTalk = chTalk;
chTalk = function () {
  if (st.mode !== 'walk' || chNear < 0) return false; const d = CHD[chNear];
  if (['الشوغون ياسوهيرو', 'الدايميو ريكو', 'الدايميو هاروكا'].includes(d[2]) && !QP2.nob.includes(d[2])) { QP2.nob.push(d[2]); toast('🏯 قابلت ' + d[2] + ' (' + QP2.nob.length + '/3)'); st.score += 60; saveQ2(); }
  const r = _chTalk(); if (r && famine && d[10]) { $('dlg').innerHTML = '<b>' + d[2] + '</b> <small>(' + d[3] + ')</small><div>' + d[10] + '</div>'; } return r;
};
// ---- crops and flowers
const FIELDS = [[-1000, -125], [-1000, -275], [1000, 255], [1000, 405], [-580, 650], [-700, 540], [250, -330], [160, 260]];
const CRN2 = 1100, cropG = mergeCol([0, 1, 2].map(k => { const g = new THREE.ConeGeometry(.1, 1, 3); g.rotateY(k * 1.05); g.translate((k - 1) * .12, .5, (k % 2 - .5) * .12); g.rotateZ((k - 1) * .1); return [g, 0xffffff]; })); cropG.deleteAttribute('color');
const cropM = new THREE.InstancedMesh(cropG, new THREE.MeshLambertMaterial({ color: 0xffffff }), CRN2); cropM.frustumCulled = false; scene.add(cropM);
const cropPos = []; for (let f = 0; f < FIELDS.length; f++) for (let r = 0; r < 5; r++) for (let c = 0; c < 28; c++) { if (cropPos.length >= CRN2) break; const x = FIELDS[f][0] - 17 + c * 1.25 + (Math.random() - .5) * .3, z = FIELDS[f][1] - 6 + r * 3 + (Math.random() - .5) * .3, h = height(x, z); cropPos.push({ x, z, h, ok: h > .8 && h < 60 && distEq(x, z) > 8, r: Math.random() }); }
cropM.count = cropPos.length;
function cropApply() {
  const s = seasonI, F = famine && s >= 2; const base = [[0x7ac04a, .35], [0x4aa03a, 1.05], [0xd8b040, 1.1], [0x7a6a50, .18]][s]; const poor = F ? [0x8a7a4a, .4] : null;
  for (let i = 0; i < cropPos.length; i++) { const p = cropPos[i], col = poor ? poor[0] : base[0], sc = (poor ? poor[1] : base[1]) * (.85 + p.r * .3); Q.setFromEuler(E.set(0, p.r * 6, 0)); M.compose(V3.set(p.x, p.h - .05, p.z), Q, Sc.set(p.ok ? 1 : 0, p.ok ? sc : 0, p.ok ? 1 : 0)); cropM.setMatrixAt(i, M); cropM.setColorAt(i, cc.setHex(col).multiplyScalar(.85 + p.r * .3)); }
  cropM.instanceMatrix.needsUpdate = true; cropM.instanceColor.needsUpdate = true;
}
const FLN = 360, flM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.2, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x201010 }), FLN); flM.frustumCulled = false; flM.count = 0; scene.add(flM);
const flR = []; for (let i = 0; i < FLN; i++) flR.push([Math.random(), Math.random(), Math.random()]); let flX = 1e9, flZ = 1e9, flDirty = true;
function flowerApply() { const pal = [[0xffb8d0, 0xffffff, 0xffe070, 0xd890ff], [0xffe040, 0x6aa8ff, 0xff6a6a, 0xffffff], [0xd8261e, 0xd8261e, 0xff9a30, 0xe8c040], null][seasonI]; if (pal) for (let i = 0; i < FLN; i++) flM.setColorAt(i, cc.setHex(pal[i % 4])); if (flM.instanceColor) flM.instanceColor.needsUpdate = true; flDirty = true; flX = 1e9; }
function flowerTick() {
  const n = seasonI === 3 || quality === 'low' && false ? 0 : quality === 'low' ? 90 : quality === 'mid' ? 220 : FLN; flM.count = (st.mode === 'walk' && !sailing) ? n : 0; if (!flM.count) return; if (Math.hypot(st.x - flX, st.z - flZ) < 5 && !flDirty) return; flX = st.x; flZ = st.z; flDirty = false; const S = 56;
  for (let i = 0; i < flM.count; i++) { const ox = flR[i][0] * S, oz = flR[i][1] * S, x = ox + S * Math.round((st.x - ox) / S), z = oz + S * Math.round((st.z - oz) / S), y = height(x, z); const s = (y < .6 || y > 18 || distEq(x, z) < 6) ? 0 : .7 + flR[i][2] * .8; Q.identity(); M.compose(V3.set(x, y + .25, z), Q, Sc.set(s, s, s)); flM.setMatrixAt(i, M); }
  flM.instanceMatrix.needsUpdate = true;
}
// ---- famine: yearly cycle, rice sacks
const SACKS = [];
function worldSeason() {
  famine = seasonI >= 2 && year % 3 === 1; cropApply(); flowerApply();
  if (famine) { toast('⚠️ مجاعة في الممالك: المحصول ضعيف'); if (!SACKS.length) for (const [x, z] of [FIELDS[0], FIELDS[2], FIELDS[4]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.9, .7, .6), new THREE.MeshLambertMaterial({ color: 0xe8d8a0, emissive: 0x403010 })); const ring = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 20, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe080, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); ring.position.y = 10; m.add(ring); m.position.set(x + 18, height(x + 18, z) + .5, z + 10); scene.add(m); SACKS.push({ m, x: x + 18, z: z + 10 }); } }
  else { for (const s of SACKS) scene.remove(s.m); SACKS.length = 0; }
  warCheck();
}
function sackTick() { for (let i = SACKS.length - 1; i >= 0; i--) { const s = SACKS[i]; s.m.rotation.y += .02; if (st.mode === 'walk' && Math.hypot(s.x - st.x, s.z - st.z) < 2.2) { QP2.aid++; saveQ2(); toast('🌾 وزّعت شوال أرز (' + QP2.aid + ')'); st.score += 40; burst(s.x, st.y + 1.2, s.z, 18); scene.remove(s.m); SACKS.splice(i, 1); } } }
// ---- war between kingdoms (north plain)
const WX = 40, WZ = -430; let warOn = false;
const soldG = side => mergeCol([[new THREE.ConeGeometry(.5, 1.5, 7, 1, true).translate(0, .75, 0), side ? 0x8a1a1a : 0x1a3a8a], [new THREE.BoxGeometry(.5, .5, .32).translate(0, 1.3, 0), side ? 0xc8a050 : 0x8aa0c8], [new THREE.SphereGeometry(.22, 7, 5).translate(0, 1.7, 0), 0xe8b08a], [new THREE.ConeGeometry(.3, .32, 7).translate(0, 1.95, 0), 0x303038], [new THREE.BoxGeometry(.05, 2.2, .05).translate(.42, 1.4, .1), 0x6a4a2a], [new THREE.ConeGeometry(.08, .35, 4).translate(.42, 2.6, .1), 0xd0d4dc], [new THREE.BoxGeometry(.04, .5, .6).translate(-.2, 1.3, .22), side ? 0xc43a2e : 0x2a5ac4]]);
const SM = [0, 1].map(s => { const m = new THREE.InstancedMesh(soldG(s), new THREE.MeshLambertMaterial({ vertexColors: true }), 8); m.frustumCulled = false; m.castShadow = quality !== 'low'; scene.add(m); return m; });
const SOLD = []; for (let s = 0; s < 2; s++) for (let i = 0; i < 8; i++) { const hx = WX + (s ? 36 : -36) + (i % 2) * 3, hz = WZ - 11 + Math.floor(i / 2) * 7; SOLD.push({ s, i, hx, hz, x: hx, z: hz, hp: 3, cool: Math.random(), dead: 0, ang: s ? Math.PI / 2 : -Math.PI / 2, aggro: false }); }
{ const banner = (x, col) => { const g = new THREE.Mesh(mergeCol([[new THREE.BoxGeometry(.2, 9, .2).translate(0, 4.5, 0), 0x3a2a1a], [new THREE.BoxGeometry(.06, 4, 2.4).translate(0, 7, 1.3), col]]), new THREE.MeshLambertMaterial({ vertexColors: true })); const z = WZ; g.position.set(x, Math.max(height(x, z), 0), z); scene.add(g); }; banner(WX - 48, 0x2a5ac4); banner(WX + 48, 0xc43a2e); }
function warCheck() { const w = seasonI === 2 || famine; if (w && !warOn) { warOn = true; toast('⚔️ اندلعت الحرب بين الجبل الأبيض ورمال الفجر عند السهل الشمالي'); } else if (!w && warOn) { warOn = false; toast('🕊️ هدنة: توقفت الحرب'); } }
function hitSOLD(dmg = 1, range = 3.8) { let n = 0; for (const s of SOLD) { if (s.dead > 0) continue; const dx = s.x - st.x, dz = s.z - st.z, d = Math.hypot(dx, dz); if (d < range * ATKR() && (dx * fwd.x + dz * fwd.z) > -.4 * d) { s.hp -= dmg; n++; s.aggro = true; burst(s.x, st.y + 1.3, s.z, 10); s.x += dx / (d || 1) * 1.5; s.z += dz / (d || 1) * 1.5; if (s.hp <= 0) { s.dead = 30; s.aggro = false; burst(s.x, st.y + 1, s.z, 30); st.score += 40; QP2.war++; saveQ2(); toast('⚔️ سقط جندي (' + QP2.war + ')'); } } } if (n) comboFx(n); return n; }
function warTick(dt) {
  for (let k = 0; k < SOLD.length; k++) { const s = SOLD[k]; let sc = 1.1;
    if (s.dead > 0) { s.dead -= dt; sc = 0; if (s.dead <= 0) { s.hp = 3; s.x = s.hx; s.z = s.hz; s.aggro = false; } }
    else { const pd = Math.hypot(st.x - s.x, st.z - s.z), walk = st.mode === 'walk' && !sailing; let tx = null, tz = null, td = 1e9;
      if (s.aggro && walk && pd < 40) { tx = st.x; tz = st.z; td = pd; } else if (warOn) { for (const o of SOLD) if (o.s !== s.s && o.dead <= 0) { const d = Math.hypot(o.x - s.x, o.z - s.z); if (d < td) { td = d; tx = o.x; tz = o.z; o.t_ = o; } } }
      if (tx !== null) { const dx = tx - s.x, dz = tz - s.z; s.ang = Math.atan2(dx, dz); if (td > 2) { const c = collide(s.x + dx / td * 4.5 * dt, s.z + dz / td * 4.5 * dt, .6); s.x = c[0]; s.z = c[1]; } else { s.cool -= dt; if (s.cool <= 0) { s.cool = 1.3; if (tx === st.x && tz === st.z) { hurt(4); clash(); } else { const o = SOLD.find(q => q.s !== s.s && q.dead <= 0 && Math.hypot(q.x - tx, q.z - tz) < .5); if (o) { o.hp -= 1; burst(o.x, 1.5 + height(o.x, o.z), o.z, 6); if (o.hp <= 0) { o.dead = 30; } } } } } }
      else { s.x = lerp(s.x, s.hx, .03); s.z = lerp(s.z, s.hz, .03); s.ang = s.s ? Math.PI / 2 : -Math.PI / 2; } }
    Q.setFromEuler(E.set(0, s.ang, 0)); M.compose(V3.set(s.x, Math.max(height(s.x, s.z), 0), s.z), Q, Sc.set(sc, sc, sc)); SM[s.s].setMatrixAt(s.i, M); }
  SM[0].instanceMatrix.needsUpdate = true; SM[1].instanceMatrix.needsUpdate = true;
}
// ---- more animals: rabbits, horses
const rabG = mergeCol([[new THREE.BoxGeometry(.4, .35, .6).translate(0, .3, 0), 0xc8b8a0], [new THREE.BoxGeometry(.28, .26, .28).translate(0, .5, .35), 0xd0c0a8], [new THREE.BoxGeometry(.06, .34, .08).translate(-.07, .8, .32), 0xd0c0a8], [new THREE.BoxGeometry(.06, .34, .08).translate(.07, .8, .32), 0xd0c0a8], [new THREE.BoxGeometry(.14, .14, .14).translate(0, .3, -.36), 0xf4f0e8]]);
const horG = mergeCol([[new THREE.BoxGeometry(.7, .8, 2).translate(0, 1.5, 0), 0x6a4a30], [new THREE.BoxGeometry(.25, 1.1, .25).translate(-.25, .55, .7), 0x5a3c26], [new THREE.BoxGeometry(.25, 1.1, .25).translate(.25, .55, .7), 0x5a3c26], [new THREE.BoxGeometry(.25, 1.1, .25).translate(-.25, .55, -.7), 0x5a3c26], [new THREE.BoxGeometry(.25, 1.1, .25).translate(.25, .55, -.7), 0x5a3c26], [new THREE.BoxGeometry(.4, 1.0, .45).translate(0, 2.2, 1.15), 0x6a4a30], [new THREE.BoxGeometry(.38, .4, .7).translate(0, 2.65, 1.5), 0x7a5a3c], [new THREE.BoxGeometry(.12, .9, .5).translate(0, 2.2, .85), 0x20140c], [new THREE.BoxGeometry(.18, .7, .18).translate(0, 1.4, -1.1), 0x20140c]]);
const RBN = 22, HRN = 8, rbM = new THREE.InstancedMesh(rabG, new THREE.MeshLambertMaterial({ vertexColors: true }), RBN), hrM = new THREE.InstancedMesh(horG, new THREE.MeshLambertMaterial({ vertexColors: true }), HRN); rbM.frustumCulled = hrM.frustumCulled = false; scene.add(rbM); scene.add(hrM);
const RAB = []; for (let i = 0; i < RBN; i++) { const cx = [[-300, -230], [-600, 600], [200, 300], [-100, 400]][i % 4]; RAB.push({ x: cx[0] + (Math.random() - .5) * 60, z: cx[1] + (Math.random() - .5) * 60, hx: cx[0], hz: cx[1], a: Math.random() * 6, t: Math.random() * 3, sp: 0, ph: Math.random() * 6 }); }
const HOR = []; for (let i = 0; i < HRN; i++) { const k = KPOS[i % 2]; HOR.push({ x: k[0] + (i < 4 ? -52 : 52) + (i % 4) * 3, z: k[1] + 56 + (i % 3) * 4, a: Math.random() * 6, ph: Math.random() * 6, hx: 0 }); }
function animalsTick(dt) {
  const nr = quality === 'low' ? 8 : RBN;
  for (let i = 0; i < RBN; i++) { const r = RAB[i]; const d = Math.hypot(r.x - st.x, r.z - st.z); if (d < 9 && st.mode === 'walk') { r.a = Math.atan2(r.x - st.x, r.z - st.z); r.sp = 8; } else { r.t -= dt; if (r.t <= 0) { r.t = 1 + Math.random() * 3; r.sp = Math.random() < .5 ? 0 : 2; r.a += (Math.random() - .5) * 3; if (Math.hypot(r.x - r.hx, r.z - r.hz) > 40) r.a = Math.atan2(r.hx - r.x, r.hz - r.z); } if (r.sp > 2) r.sp *= .93; }
    const nx = r.x + Math.sin(r.a) * r.sp * dt, nz = r.z + Math.cos(r.a) * r.sp * dt; if (height(nx, nz) > .8) { r.x = nx; r.z = nz; } else r.a += 2;
    const hop = r.sp > .3 ? Math.abs(Math.sin(st.t * 8 + r.ph)) * .35 : 0; Q.setFromEuler(E.set(0, r.a, 0)); const s = i < nr ? 1 : 0; M.compose(V3.set(r.x, height(r.x, r.z) + hop, r.z), Q, Sc.set(s, s, s)); rbM.setMatrixAt(i, M); }
  rbM.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < HRN; i++) { const h = HOR[i]; Q.setFromEuler(E.set(0, h.a + Math.sin(st.t * .3 + h.ph) * .3, 0)); M.compose(V3.set(h.x, height(h.x, h.z) + Math.sin(st.t * .8 + h.ph) * .02, h.z), Q, Sc.set(.85, .85, .85)); hrM.setMatrixAt(i, M); } hrM.instanceMatrix.needsUpdate = true;
}
worldSeason();
function progTick(dt) { warTick(dt); animalsTick(dt); sackTick(); if (gameFrame % 6 === 0) flowerTick(); dayTick(dt); deerTick(dt); craneTick(dt); ffTick(dt); chTick(dt); petalTick(dt); if (gameFrame % 2 === 0) birdTick(st.t); if (fireHeld && st.mode === 'walk' && !sailing) { holdT += dt; if (holdT >= .9 && gameFrame % 3 === 0) emit(st.x + (Math.random() - .5) * 1.4, st.y + 1 + Math.random() * 1.6, st.z + (Math.random() - .5) * 1.4, 0, 2, 0, .5, 1.8, 0); } orbTick(dt); bossTick(dt); samNinTick(dt); if (gameFrame % 6 === 0) grassTick(); if (gameFrame % 15 === 0) qTick(); if (gameFrame % 20 === 0) trTick(); if (fireHeld) input.fire = true; lanterns(dt); drs(dt); abilCd -= dt; const d = st.score - lastScore; lastScore = st.score; if (d > 0) addXP(d); if (gameFrame % 10 === 0) progHud(); }
function ability() {
  if (LV < 5 || st.mode !== 'walk' || abilCd > 0) return; abilCd = 9; toast('🔥 عاصفة اللهب!');
  for (let k = 0; k < 4; k++) setTimeout(() => burst(st.x + (Math.random() - .5) * 10, st.y + 1, st.z + (Math.random() - .5) * 10, 40), k * 90);
  if (AC) { clash(); setTimeout(clash, 120); }
  for (const o of G) { if (o.hp > 0 && Math.hypot(o.x - st.x, o.z - st.z) < 14) { o.hp -= 2; o.kx = (o.x - st.x) * .6; o.kz = (o.z - st.z) * .6; if (o.hp <= 0) { st.score += 20; burst(o.x, st.y + 1, o.z, 30); } } }
  for (const g of KG) { if (g.dead > 0) continue; if (Math.hypot(g.x - st.x, g.z - st.z) < 14) { g.hp -= 2; g.hostile = true; if (g.hp <= 0) { g.dead = 60; st.score += 30; burst(g.x, st.y + 1, g.z, 30); } } }
  panic(st.x, st.z, 16); if (hitBoss(3, 15)) clash();
}
bA.addEventListener('pointerdown', e => { e.preventDefault(); ability(); });
addEventListener('keydown', e => { if (e.code === 'KeyQ') ability(); });
function hurt(d) { if (sailing || dashT > 0) return; st.hp = Math.max(0, st.hp - d * (LV >= 2 ? .75 : 1)); hurtT = .35; thud(); }
function gameTick(dt) {
  gameFrame++; if (gameFrame % 2 === 0) writeNPC();
  if (slash.material.opacity > 0) slash.material.opacity = Math.max(0, slash.material.opacity - dt * 3.5);
  if (dlgT > 0) { dlgT -= dt; if (dlgT <= 0) $('dlg').style.display = 'none'; }
  if (gameFrame % 12 === 0) { const on = st.mode === 'walk' && (sailing || Math.hypot(st.x - ship.x, st.z - ship.z) < 26); $('bShip').classList.toggle('on', on); }
  if (gameFrame % 12 === 0 && st.mode === 'walk') { nearNpc = nearestNpc(4.8); $('bTalk').classList.toggle('on', nearNpc >= 0); }
  // guards
  const want = st.wanted > 0 ? Math.min(10, 2 + st.wanted * 2) : 0; let alv = 0, nearG = 1e9;
  for (const o of G) if (o.hp > 0) { alv++; const dx = st.x - o.x, dz = st.z - o.z, d = Math.hypot(dx, dz); nearG = Math.min(nearG, d); if (st.wanted === 0) { o.hp = 0; continue; }
    if (st.mode === 'walk') { if (d > 2.2) { const sp = 5 + st.wanted * .7; const c = collide(o.x + dx / d * sp * dt + o.kx * dt, o.z + dz / d * sp * dt + o.kz * dt, .7); o.x = c[0]; o.z = c[1]; } else { o.cool -= dt; if (o.cool <= 0) { o.cool = 1.15; hurt(5 + st.wanted * 2); const kb = collide(st.x + (dx / d) * -0.6, st.z + (dz / d) * -0.6, .6); } } o.kx *= .9; o.kz *= .9; }
    o.ang = Math.atan2(-dx, -dz); }
  if (st.wanted > 0 && alv < want) { spawnT -= dt; if (spawnT <= 0) { spawnGuard(); spawnT = 2.5; } }
  gM.count = G.length; for (let g = 0; g < G.length; g++) { const o = G[g]; Q.setFromEuler(E.set(0, o.ang, 0)); const y = height(o.x, o.z); M.compose(V3.set(o.x, y, o.z), Q, Sc.set(o.hp > 0 ? 1.15 : 0, o.hp > 0 ? 1.15 : 0, o.hp > 0 ? 1.15 : 0)); gM.setMatrixAt(g, M); } gM.instanceMatrix.needsUpdate = true;
  // wanted decay
  if (st.wanted > 0 && (nearG > 30 || st.mode === 'fly')) { wantedCool -= dt; if (wantedCool <= 0) { st.wanted--; wantedCool = 20; if (st.wanted === 0) { st.bounty = 0; toast('هدأت الأمور، انسحب الحرس'); } } }
  if (nearG > 25 && st.hp < 100 && st.hp > 0) st.hp = Math.min(100, st.hp + (LV >= 4 ? 10 : 4) * dt);
  if (st.hp <= 0) { const b = st.bounty; st.score = Math.max(0, st.score - b); st.hp = 100; st.wanted = 0; st.bounty = 0; for (const o of G) o.hp = 0; st.x = 0; st.z = S + 30; st.y = height(0, S + 30); st.yaw = 0; setMode('walk'); toast('قبضوا عليك! دفعت المكافأة ' + b); }
  hurtT = Math.max(0, hurtT - dt); $('hit').style.opacity = hurtT > 0 ? .55 * hurtT / .35 : 0;
  $('hpw').style.display = st.mode === 'walk' || st.hp < 100 ? 'block' : 'none'; $('hpb').style.width = st.hp + '%';
  const w = $('wanted'); if (st.wanted > 0) { w.style.display = 'block'; w.textContent = '⭐'.repeat(st.wanted) + '  مطلوب · المكافأة ' + st.bounty; } else w.style.display = 'none';
}
$('bLand').addEventListener('pointerdown', e => { e.preventDefault(); setMode(st.mode === 'fly' ? 'walk' : 'fly'); });
$('bTalk').addEventListener('pointerdown', e => { e.preventDefault(); talk(); });
$('bShip').addEventListener('pointerdown', e => { e.preventDefault(); shipToggle(); });
addEventListener('keydown', e => { if (e.code === 'KeyB') shipToggle(); });
addEventListener('keydown', e => { if (e.code === 'KeyE') talk(); if (e.code === 'KeyL') setMode(st.mode === 'fly' ? 'walk' : 'fly'); if (e.code === 'KeyF') input.fire = true; });
function update(dt) {
  st.t += dt;
  // input
  let ix = input.x, iy = input.y;
  if (keys.ArrowLeft || keys.KeyA) ix -= 1; if (keys.ArrowRight || keys.KeyD) ix += 1; if (keys.ArrowUp || keys.KeyW) iy += 1; if (keys.ArrowDown || keys.KeyS) iy -= 1;
  const boost = input.boost || keys.ShiftLeft || keys.ShiftRight;
  ix = clamp(ix, -1, 1); iy = clamp(iy, -1, 1);
  if (st.mode === 'walk') walkMove(ix, iy, boost, dt); else {
  st.yaw -= ix * 1.25 * dt; st.pitch = clamp(st.pitch + iy * .9 * dt - (iy === 0 ? st.pitch * .5 * dt : 0), -.85, .75);
  st.roll = lerp(st.roll, -ix * .7, 1 - Math.exp(-4 * dt));
  const target = boost ? 80 : 36 + Math.max(0, -st.pitch) * 24; st.speed = lerp(st.speed, target, 1 - Math.exp(-1.8 * dt)); st.boost = lerp(st.boost, boost ? 1 : 0, 1 - Math.exp(-3 * dt));
  const cp = Math.cos(st.pitch); fwd.set(-Math.sin(st.yaw) * cp, Math.sin(st.pitch), -Math.cos(st.yaw) * cp);
  st.x += fwd.x * st.speed * dt; st.y += fwd.y * st.speed * dt; st.z += fwd.z * st.speed * dt;
  const lim = 1750; st.x = clamp(st.x, -lim, lim); st.z = clamp(st.z, -lim, lim);
  const gh = Math.max(height(st.x, st.z), SEA_Y), inCity = Math.max(Math.abs(st.x), Math.abs(st.z)) < S + 12, minY = gh + (inCity ? 7 : 6);
  if (st.speed > 18) { const l = GRID.get(gk(Math.floor(st.x / 16), Math.floor(st.z / 16))); if (l) for (const o of l) if (o.B && o.B.s === 0 && Math.abs(st.x - o[0]) < o.B.w / 2 + 1.5 && Math.abs(st.z - o[1]) < o.B.d / 2 + 1.5 && st.y < o.B.gy + o.B.h + 3) { collapse(o.B); st.speed *= .55; st.score += 10; toast('💥 اصطدمت بمبنى وانهار'); } }
  if (st.speed > 18) for (const T of STR) if (!T.s && Math.abs(st.x - T.x) < T.hw + 2 && Math.abs(st.z - T.z) < T.hd + 2 && st.y < T.y0 + T.h) { hitStr(st.x, st.z, 3, 3); st.speed *= .5; }
  if (st.y < minY) { st.y = minY; if (st.pitch < 0) st.pitch *= .9; } st.y = Math.min(st.y, 420);
  hero.position.set(st.x, st.y, st.z); hero.rotation.set(st.pitch, st.yaw, st.roll);
  }
  // cape wave
  const cp2 = hero.userData.cape.geometry.attributes.position; for (let i = 0; i < cp2.count; i++) { const y = -cp2.getY(i); cp2.setZ(i, Math.sin(st.t * 9 + y * 2.2) * .12 * y + y * (.05 + st.speed * .008)); } cp2.needsUpdate = true;
  hero.userData.glow.scale.setScalar(5 + Math.sin(st.t * 14) * .6 + st.boost * 2.5);
  // flames under feet
  fireAcc += st.mode === 'fly' ? dt * (70 + st.boost * 60) : 0; while (fireAcc > 1) { fireAcc--; const a = Math.random() * 6.28, r = .5 + Math.random() * .7; tmp.set(Math.cos(a) * r, -1.3 + Math.random() * 1.8, Math.sin(a) * r + .1).applyEuler(hero.rotation).multiplyScalar(1.05); emit(st.x + tmp.x, st.y + tmp.y, st.z + tmp.z, -fwd.x * (4 + st.speed * .12) + (Math.random() - .5) * 1.5, 1.5 + Math.random() * 2.5, -fwd.z * (4 + st.speed * .12) + (Math.random() - .5) * 1.5, .7 + Math.random() * .7, 2.2 + Math.random() * 1.6, 0); }
  // ambient embers
  for (let q = 0; q < 2; q++) if (st.mode === 'fly' || q === 0) { const ra = Math.random() * 6.283, rr = 24 + Math.random() * 66; emit(st.x + Math.cos(ra) * rr + fwd.x * 34, st.y + (Math.random() - .5) * 60 + 10, st.z + Math.sin(ra) * rr + fwd.z * 34, (Math.random() - .5) * 3, -.5 - Math.random(), (Math.random() - .5) * 3, 5 + Math.random() * 3, 1.3 + Math.random() * 1.2, 1); }
  // city fires
  for (let i = 0; i < fires.length; i++) if (Math.random() < .5 * dt * 60 * .35) { const f = fires[i]; emit(f[0] + (Math.random() - .5) * 2, f[1], f[2] + (Math.random() - .5) * 2, (Math.random() - .5) * 2, 6 + Math.random() * 6, (Math.random() - .5) * 2, 1.4 + Math.random(), 4 + Math.random() * 5); }
  gameTick(dt);
  stepBuildings(dt); progTick(dt); kgTick(dt); seaTick(dt); if (!sailing) shipUpdate(); animSea(st.t); animBoats(st.t);
  stepParticles(dt);
  fireTimer -= dt; if (input.fire && fireTimer <= 0) { if (st.mode === 'walk') { if (sailing) { cannon(); fireTimer = .3; } else if (holdT >= .9) { heavyAttack(); fireTimer = 1.15; holdT = 0; } else { attack(); fireTimer = .55; } } else { petalGust(); fireTimer = 1.2; } } input.fire = false;
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i]; b.t += dt; b.v.y -= 22 * dt; b.s.position.addScaledVector(b.v, dt); emit(b.s.position.x, b.s.position.y, b.s.position.z, 0, 1, 0, .6, 4);
    const gy = height(b.s.position.x, b.s.position.z) + (Math.max(Math.abs(b.s.position.x), Math.abs(b.s.position.z)) < S ? 7 : 0);
    if (b.s.position.y < gy || b.t > 3) { explode(b.s.position); scene.remove(b.s); balls.splice(i, 1); }
  }
  for (let i = shocks.length - 1; i >= 0; i--) { const s = shocks[i]; s.t += dt; const k = s.t / .7; s.m.scale.setScalar(2 + k * 40); s.m.material.opacity = .8 * (1 - k); if (k >= 1) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); } }
  // ring
  tmp.set(st.x, st.y, st.z).sub(ringMesh.position); const along = tmp.dot(ringNormal), rad = Math.hypot(tmp.x - ringNormal.x * along, tmp.y, tmp.z - ringNormal.z * along);
  if (st.mode === 'fly' && Math.abs(along) < 6 && rad < 17) { ringsDone++; st.score += 100; sfx(660, 1320, .4, .3, 'triangle'); toast(ringsDone >= NR ? 'أنهيت كل الحلقات! 🔥' : 'حلقة ' + ringsDone + '/' + NR + ' +100'); for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28; emit(ringMesh.position.x + Math.cos(a) * 15, ringMesh.position.y + Math.sin(a) * 15, ringMesh.position.z, Math.cos(a) * 8, Math.sin(a) * 8, 0, 1, 4); } if (ringsDone >= NR) { ringsDone = 0; ringI = 0; st.score += 500; } else ringI = (ringI + 1) % ringPts.length; placeRing(); }
  for (const p of POIS) if (!p.d && Math.hypot(st.x - p.x, st.z - p.z) < p.r) { p.d = 1; disc++; st.score += 50; toast('✨ ' + p.n); sfx(880, 660, 1.2, .15, 'sine'); }
  ringGlow.material.opacity = .3 + Math.sin(st.t * 5) * .1;
  const vx = ringMesh.position.x - st.x, vz = ringMesh.position.z - st.z; let df = Math.atan2(-vx, -vz) - st.yaw; df = Math.atan2(Math.sin(df), Math.cos(df));
  $('arrow').style.transform = `rotate(${-df * 180 / Math.PI}deg)`; $('dist').textContent = Math.round(Math.hypot(vx, vz, ringMesh.position.y - st.y)) + ' م';
  // camera
  if (st.mode === 'walk') walkCamera(dt); else {
  const back = (window.__camBack ?? 20) + st.boost * 6; camPos.set(st.x - fwd.x * back, st.y - fwd.y * back + 8.5, st.z - fwd.z * back); if (camPos.y - st.y < 40) { const f = camClear(camPos.x, camPos.z, 3); if (f < 1) { camPos.x = st.x + (camPos.x - st.x) * f; camPos.z = st.z + (camPos.z - st.z) * f; } }
  camera.position.lerp(camPos, 1 - Math.exp(-5 * dt)); const cg = Math.max(height(camera.position.x, camera.position.z), SEA_Y) + 4; if (camera.position.y < cg) camera.position.y = cg;
  camLook.set(st.x + fwd.x * 16, st.y + fwd.y * 16 - 1, st.z + fwd.z * 12); camera.lookAt(camLook); camera.rotation.z += st.roll * .3 * 0; camera.up.set(Math.sin(st.roll * .25), 1, 0);
  const fov = 62 + st.boost * 16; if (Math.abs(camera.fov - fov) > .05) { camera.fov = lerp(camera.fov, fov, .1); camera.updateProjectionMatrix(); }
  }
  // sky + glow follow camera
  sun.target.position.set(Math.round(st.x / 8) * 8, 0, Math.round(st.z / 8) * 8); sun.position.copy(sun.target.position).addScaledVector(sunDir, 450); sun.shadow.camera.updateMatrixWorld();
  sky.position.copy(camera.position); skyMat.uniforms.uTime.value = st.t; bobTime.value = st.t;
  tmp.copy(camera.position).addScaledVector(sunDir, 1400); sunSprite.position.copy(tmp);
  const sunScreen = tmp.clone().project(camera); const vis = sunScreen.z < 1 ? Math.max(0, 1 - Math.hypot(sunScreen.x, sunScreen.y) * .7) : 0; sunSprite.material.opacity = .3 + vis * .3;
  flares.forEach((f, i) => { const k = (i + 1) * .55; f.position.copy(camera.position).add(tmp.clone().sub(camera.position).lerp(new THREE.Vector3().copy(camera.position).add(fwd.clone().multiplyScalar(300)), clamp(k * .5, 0, .8)).sub(camera.position).normalize().multiplyScalar(600)); f.scale.setScalar(60 + i * 70); f.material.opacity = vis * .18 / (i + 1); });
  if (AC) { if (seaG) seaG.gain.value = seaMask(st.x, st.z) * .05; windG.gain.value = .015 + st.speed / 95 * .06; windF.frequency.value = 350 + st.speed * 7; }
  hud();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (quality === 'low' && now - last < 30) return;
  let dt = clamp((now - last) / 1000, 0, .05); last = now;
  if (st.run) update(dt); else { st.t += dt; skyMat.uniforms.uTime.value = st.t; stepParticles(dt); }
  // adaptive resolution
  fpsAcc += dt; fpsN++; if (fpsN >= 45) { const avg = fpsAcc / fpsN; if (!P.get('q')) { if (avg > .027 && scale > .6) { scale = Math.max(.6, scale - .1); resize(); } else if (avg > .034 && sun.castShadow) { sun.castShadow = false; } else if (avg < .0185 && scale < dprCap) { scale = Math.min(dprCap, scale + .05); resize(); } } window.__fps = Math.round(1 / avg); fpsAcc = 0; fpsN = 0; }
  renderer.render(scene, camera);
}
function begin() {
  $('menu').style.display = 'none'; $('hud').style.display = 'block'; zone.style.display = 'block'; st.run = true; if (!AC) audioInit(); else AC.resume(); loadTracks();
  if (document.documentElement.requestFullscreen && !P.get('auto')) document.documentElement.requestFullscreen().catch(() => { });
  try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { }
  toast('تحليق هادئ... استمتع بالمنظر');
}
placeRing(); resize(); addEventListener('resize', resize);
$('bM').addEventListener('pointerdown', e => { e.preventDefault(); muted = !muted; if (master) master.gain.value = muted ? 0 : .9; $('bM').textContent = muted ? '🔇' : '🔊'; try { localStorage.setItem('ember-mute', muted ? '1' : '0'); } catch (x) { } });
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) AC.suspend(); else AC.resume(); });
try { if (localStorage.getItem('ember-mute') === '1') { muted = true; $('bM').textContent = '🔇'; } } catch (x) { }
document.querySelectorAll('.qb').forEach(b => b.addEventListener('click', () => setQuality(b.dataset.q)));
$('bQ').addEventListener('pointerdown', e => { e.preventDefault(); setQuality(quality === 'low' ? 'mid' : quality === 'mid' ? 'high' : 'low'); });
setQuality(quality);
camera.position.set(st.x, st.y + 6, st.z + 16); camera.lookAt(st.x, st.y, st.z - 40);
const go = $('go'); go.disabled = false; go.textContent = 'ابدأ التحليق'; go.addEventListener('click', begin);
// menu idle fly-by camera
const menuCam = () => { if (!st.run) { const t = st.t * .12; camera.position.set(Math.sin(t) * 260, 90, Math.cos(t) * 260 - 40); camera.lookAt(0, 20, -40); hero.visible = false; } else hero.visible = true; };
setInterval(menuCam, 16);
// ===== v26: حياة المدينة حسب الوقت + مهرجان الساكورا الليلي =====
let festOn = false, fwT = 1.5, festBob = 0;
const NPCN0 = NPCN;
const _writeNPC26 = writeNPC;
writeNPC = function () {
  const n = window.__night || 0;
  const cnt = festOn ? NPCN0 : Math.round(NPCN0 * (1 - .55 * Math.min(1, n * 1.3)));
  army.count = cnt; for (const m of faceMs) m.count = cnt;
  _writeNPC26();
};
const FLAN = 34, flanM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.15, 0), new THREE.MeshBasicMaterial({ color: 0xffc266, fog: false }), FLAN);
flanM.frustumCulled = false; flanM.visible = false; scene.add(flanM);
const flanP = []; for (let i = 0; i < FLAN; i++) { const a = i / FLAN * 6.2832, r = 52 + (i % 3) * 14; const x = Math.cos(a) * r, z = -120 + Math.sin(a) * r; flanP.push({ x, z, y: Math.max(height(x, z), 0) + 26 + (i % 4) * 5, p: Math.random() * 6.28 }); }
const FL2 = 10, fl2M = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5, .6, 1.1, 7), new THREE.MeshBasicMaterial({ color: 0xffd08a, fog: false }), FL2);
fl2M.frustumCulled = false; fl2M.visible = false; scene.add(fl2M);
const fl2P = []; for (let i = 0; i < FL2; i++) fl2P.push({ x: (Math.random() - .5) * 90, z: -120 + (Math.random() - .5) * 90, y: 8 + Math.random() * 40, v: 1.4 + Math.random(), p: Math.random() * 6.28 });
function festTick(dt) {
  const n = window.__night || 0;
  const want = seasonI === 0 && n > .5 && !famine;
  if (want !== festOn) { festOn = want; flanM.visible = fl2M.visible = festOn; if (festOn) toast('🎆 مهرجان الساكورا الليلي في المدينة'); }
  if (!festOn) return;
  festBob += dt;
  for (let i = 0; i < FLAN; i++) { const l = flanP[i], s = 1 + Math.sin(festBob * 2 + l.p) * .18; Q.identity(); M.compose(V3.set(l.x, l.y + Math.sin(festBob * .8 + l.p) * 1.6, l.z), Q, Sc.set(s, s, s)); flanM.setMatrixAt(i, M); }
  flanM.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < FL2; i++) { const l = fl2P[i]; l.y += l.v * dt; if (l.y > 110) { l.y = 8; l.x = (Math.random() - .5) * 90; l.z = -120 + (Math.random() - .5) * 90; } Q.identity(); M.compose(V3.set(l.x + Math.sin(festBob * .6 + l.p) * 3, l.y, l.z + Math.cos(festBob * .5 + l.p) * 3), Q, Sc.set(1, 1, 1)); fl2M.setMatrixAt(i, M); }
  fl2M.instanceMatrix.needsUpdate = true;
  fwT -= dt;
  if (fwT <= 0) { fwT = 1.6 + Math.random() * 1.8; fwBurst(); }
}
function fwBurst() {
  const x = (Math.random() - .5) * 80, z = -120 + (Math.random() - .5) * 70, y = 68 + Math.random() * 26;
  for (let k = 0; k < 95; k++) { const a = Math.random() * 6.2832, b = Math.acos(2 * Math.random() - 1), sp = 9 + Math.random() * 16; emit(x, y, z, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp * .9, Math.sin(b) * Math.sin(a) * sp, 1.5 + Math.random() * 1.0, 1.3 + Math.random() * 1.3, 1); }
  for (let k = 0; k < 24; k++) { const a = Math.random() * 6.2832, sp = 3 + Math.random() * 5; emit(x, y, z, Math.cos(a) * sp, 2 + Math.random() * 3, Math.sin(a) * sp, 1.2, 1.8 + Math.random() * 1.5, 1); }
  if (AC) { sfx(760, 180, .4, .16, 'triangle'); setTimeout(() => { try { thud(); } catch (e) { } }, 220); }
}
const _progTick26 = progTick;
progTick = function (dt) { _progTick26(dt); festTick(dt); };

// ===== v28: حياة البحر — دلافين في الماية المفتوحة ونوارس فوق الميناء =====
const DOLN = 8, dolG = mergeCol([
  [new THREE.SphereGeometry(1, 12, 8).scale(.36, .42, 1.65), 0x5a7f9e],
  [new THREE.SphereGeometry(.33, 8, 6).scale(1, .92, 1.15).translate(0, .03, 1.24), 0x628aa8],
  [new THREE.ConeGeometry(.1, .62, 6).rotateX(Math.PI / 2).translate(0, -.03, 1.9), 0x4a6b86],
  [new THREE.ConeGeometry(.36, .78, 3).scale(.26, 1, 1).rotateX(-.28).translate(0, .5, -.12), 0x3f5a72],
  [new THREE.ConeGeometry(.38, .66, 3).rotateX(-Math.PI / 2).scale(1, .09, 1).rotateY(.5).translate(.2, 0, -1.66), 0x3f5a72],
  [new THREE.ConeGeometry(.38, .66, 3).rotateX(-Math.PI / 2).scale(1, .09, 1).rotateY(-.5).translate(-.2, 0, -1.66), 0x3f5a72],
  [new THREE.ConeGeometry(.2, .5, 3).rotateX(-Math.PI / 2).scale(1, .1, 1).rotateY(.85).translate(-.3, -.2, .5), 0x46637c],
  [new THREE.ConeGeometry(.2, .5, 3).rotateX(-Math.PI / 2).scale(1, .1, 1).rotateY(-.85).translate(.3, -.2, .5), 0x46637c]]);
const dolM = new THREE.InstancedMesh(dolG, new THREE.MeshLambertMaterial({ vertexColors: true }), DOLN);
dolM.frustumCulled = false; scene.add(dolM);
const DOLC = [400, 1600];
const DOL = []; for (let i = 0; i < DOLN; i++) DOL.push({ a: i * .62, r: 26 + (i % 4) * 9, p: i * .9, sp: .085 + (i % 3) * .01, T: 3.1 + (i % 3) * .6 });
const GULN = 14, gulG = mergeCol([
  [new THREE.BoxGeometry(.16, .16, .52), 0xf2f4f8],
  [new THREE.BoxGeometry(1.3, .045, .3).translate(0, .02, -.02), 0xe4e8f0],
  [new THREE.BoxGeometry(.12, .12, .16).translate(0, .05, .3), 0xd8dce6],
  [new THREE.BoxGeometry(.1, .06, .18).translate(0, .02, -.3), 0xc8ccd8]]);
const gulM = new THREE.InstancedMesh(gulG, new THREE.MeshLambertMaterial({ vertexColors: true }), GULN);
gulM.frustumCulled = false; scene.add(gulM);
const GUL = []; for (let i = 0; i < GULN; i++) GUL.push({ cx: 300 + (i % 3) * 30 - 30, cz: 1380 + (i % 4) * 40, r: 30 + (i % 5) * 10, y: 15 + (i % 4) * 6, w: .15 + (i % 3) * .05, p: Math.random() * 6.28 });
const DOLJ = .62, DOLH = 4.2;
function seaLifeTick(dt) {
  for (let i = 0; i < DOLN; i++) {
    const d = DOL[i], a = d.a + st.t * d.sp;
    const x = DOLC[0] + Math.cos(a) * d.r, z = DOLC[1] + Math.sin(a) * d.r * .8;
    const vx = -Math.sin(a) * d.r * d.sp, vz = Math.cos(a) * d.r * .8 * d.sp;
    const hd = Math.hypot(vx, vz), yaw = Math.atan2(vx, vz);
    const cyc = (st.t / d.T + d.p * .137) % 1, u = cyc / DOLJ;
    let y, pitch;
    if (u <= 1) {
      y = SEA_Y + Math.sin(Math.PI * u) * DOLH - .3;
      pitch = -Math.atan2(Math.cos(Math.PI * u) * Math.PI * DOLH / (DOLJ * d.T), hd);
    } else { y = SEA_Y - 1.6; pitch = .6; }
    Q.setFromEuler(E.set(pitch, yaw, 0, 'YXZ'));
    const s = .95 + (i % 3) * .08;
    M.compose(V3.set(x, y, z), Q, Sc.set(s, s, s)); dolM.setMatrixAt(i, M);
  }
  dolM.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < GULN; i++) {
    const g = GUL[i], a = g.p + st.t * g.w;
    const x = g.cx + Math.cos(a) * g.r, z = g.cz + Math.sin(a) * g.r * .8;
    const y = g.y + Math.sin(st.t * .9 + g.p) * 1.6 + Math.sin(st.t * 7 + g.p) * .25;
    Q.setFromEuler(E.set(0, -a + Math.PI / 2, Math.sin(st.t * 6 + g.p) * .3));
    M.compose(V3.set(x, y, z), Q, Sc.set(1.35, 1.35, 1.35)); gulM.setMatrixAt(i, M);
  }
  gulM.instanceMatrix.needsUpdate = true;
}
const _progTick28 = progTick;
progTick = function (dt) { _progTick28(dt); seaLifeTick(dt); };

window.__game = { SOLD, SACKS, cropPos, RAB, HOR, warCheck, worldSeason, famineGet: () => famine, warGet: () => warOn, setYear: v => { year = v; }, hitSOLD, tod: () => tod, setTod: v => { tod = v; todFreeze = true; }, setSeason: v => { seasonI = v; applySeason(); }, DEER, seasonI: () => seasonI, KPOS, CHM, CHD, chTalk, chTick, KING, dash, heavyAttack, ORBS, spawnOrb, holdGet: () => holdT, dashGet: () => [dashT, dashCd], SAM, NIN, SHU, hitSAM, hitNIN, armyPos, npcAt, npcBY, npcFam, npcRole, BS, hitBoss, TR, trWant, QP2, qTick, renderQ, camera, scene, renderer, height, addXP, ability, lvGet: () => [LV, XP], KG, PIR, CB, cannon, fireCB, shipHpGet: () => shipHp, STR, collapseS, hitStr, ship, shipToggle, sailing: () => sailing, QS, BL, collapse, hitBuildings, stepBuildings, boats, SEA_Y, setMode, talk, attack, NPCN, armyPos, npcAt, st, begin, input, camera, THREE, scene, renderer, set(o) { Object.assign(st, o); } };
if (P.get('auto')) { begin(); }
requestAnimationFrame(frame);
// ===== v25: طقس حيّ (مطر، عاصفة رعدية، ثلج، ضباب) + ثلج الأرض + تفتّح الساكورا + وضع تصوير =====
const WXK = { clear: ['', 'صافي'], rain: ['', 'مطر'], storm: ['', 'عاصفة رعدية'], snow: ['', 'ثلج'], mist: ['', 'ضباب'] };
let wxKind = 'clear', wxTimer = 70, wxAmt = 0, wxFlash = 0, wxNextFlash = 8, wxForced = false;
let WX_FOG0 = scene.fog.density;
let terrMat = null;
scene.traverse(o => { if (!terrMat && o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position && o.geometry.attributes.position.count > 60000 && o.geometry.attributes.color) terrMat = o.material; });
const wxOv = document.createElement('div'); wxOv.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:rgba(26,36,58,0)';
const flOv = document.createElement('div'); flOv.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:#f2f6ff;opacity:0';
document.getElementById('c').after(wxOv, flOv);
const wInfo = document.createElement('div'); wInfo.id = 'winfo';
wInfo.style.cssText = 'position:absolute;top:calc(124px + env(safe-area-inset-top));right:12px;font:700 12px sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;direction:rtl';
document.body.appendChild(wInfo);
const PRN = 560, SNN = 420;
const prM = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, 1, .03), new THREE.MeshBasicMaterial({ color: 0xa8c0e0, transparent: true, opacity: .34, depthWrite: false }), PRN);
prM.frustumCulled = false; prM.count = 0; prM.visible = false; scene.add(prM);
const snM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.075, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .92, depthWrite: false }), SNN);
snM.frustumCulled = false; snM.count = 0; snM.visible = false; scene.add(snM);
const PR = []; for (let i = 0; i < PRN; i++) PR.push({ x: 0, y: 0, z: 0, p: Math.random() * 6.28, s: .8 + Math.random() * .7 });
function wxPick() {
  const r = Math.random(); let k = 'clear';
  if (seasonI === 3) k = r < .6 ? 'snow' : r < .82 ? 'mist' : 'clear';
  else if (seasonI === 0) k = r < .3 ? 'rain' : r < .46 ? 'mist' : 'clear';
  else if (seasonI === 1) k = r < .12 ? 'rain' : r < .24 ? 'storm' : 'clear';
  else k = r < .26 ? 'rain' : r < .44 ? 'storm' : r < .58 ? 'mist' : 'clear';
  return k === wxKind ? 'clear' : k;
}
function wxSet(k, silent) {
  wxKind = k; wxAmt = 0; wxTimer = 100 + Math.random() * 130; wxNextFlash = 4 + Math.random() * 6;
  if (k === 'rain' || k === 'storm' || k === 'snow') for (const p of PR) { p.x = st.x + (Math.random() - .5) * 110; p.z = st.z + (Math.random() - .5) * 110; p.y = st.y - 16 + Math.random() * 66; }
  if (!silent) toast(k === 'clear' ? 'صفا الجو' : WXK[k][1]);
}
function weatherTick(dt) {
  if (!wxForced) { wxTimer -= dt; if (wxTimer <= 0) wxSet(wxPick()); }
  const tgt = wxKind === 'clear' ? 0 : 1; wxAmt += (tgt - wxAmt) * Math.min(1, dt * .55); if (wxAmt < .004) wxAmt = tgt === 0 ? 0 : wxAmt;
  const snow = wxKind === 'snow', storm = wxKind === 'storm';
  const cap = snow ? (quality === 'low' ? 120 : quality === 'mid' ? 240 : SNN) : (quality === 'low' ? 150 : quality === 'mid' ? 320 : PRN);
  const n = (wxKind === 'rain' || storm || snow) ? Math.round(cap * wxAmt) : 0;
  prM.count = snow ? 0 : n; prM.visible = !snow && n > 0;
  snM.count = snow ? n : 0; snM.visible = snow && n > 0;
  if (n > 0) {
    if (snow) {
      for (let i = 0; i < n; i++) {
        const p = PR[i];
        p.y -= (4.6 + p.s) * dt; p.x += (Math.sin(st.t * .6 + p.p) * 1.9 + .8) * dt; p.z += Math.cos(st.t * .45 + p.p) * .9 * dt;
        if (p.x - st.x > 55) p.x -= 110; else if (p.x - st.x < -55) p.x += 110;
        if (p.z - st.z > 55) p.z -= 110; else if (p.z - st.z < -55) p.z += 110;
        if (p.y < st.y - 20) { p.y = st.y + 26 + Math.random() * 30; p.x = st.x + (Math.random() - .5) * 110; p.z = st.z + (Math.random() - .5) * 110; }
        const sc = p.s; Q.identity(); M.compose(V3.set(p.x, p.y, p.z), Q, Sc.set(sc, sc, sc)); snM.setMatrixAt(i, M);
      }
      snM.instanceMatrix.needsUpdate = true;
    } else {
      prM.material.opacity = storm ? .46 : .32;
      const fall = storm ? 62 : 46, drift = storm ? 5.2 : 3.4;
      Q.setFromEuler(E.set(.13, 0, .07));
      for (let i = 0; i < n; i++) {
        const p = PR[i];
        p.y -= fall * dt; p.x += (drift + Math.sin(st.t * .7 + p.p) * .7) * dt; p.z += drift * .35 * dt;
        if (p.x - st.x > 55) p.x -= 110; else if (p.x - st.x < -55) p.x += 110;
        if (p.z - st.z > 55) p.z -= 110; else if (p.z - st.z < -55) p.z += 110;
        if (p.y < st.y - 20) { p.y = st.y + 26 + Math.random() * 30; p.x = st.x + (Math.random() - .5) * 110; p.z = st.z + (Math.random() - .5) * 110; }
        M.compose(V3.set(p.x, p.y, p.z), Q, Sc.set(1, 2.4, 1)); prM.setMatrixAt(i, M);
      }
      prM.instanceMatrix.needsUpdate = true;
    }
  }
  const dim = storm ? .5 : wxKind === 'rain' ? .3 : wxKind === 'mist' ? .2 : snow ? .14 : 0;
  sun.intensity *= 1 - dim * wxAmt; hemi.intensity *= 1 - dim * .7 * wxAmt;
  const dens = wxKind === 'mist' ? WX_FOG0 * 4.5 : storm ? WX_FOG0 * 1.35 : wxKind === 'rain' ? WX_FOG0 * 1.5 : snow ? WX_FOG0 * 1.2 : WX_FOG0;
  scene.fog.density = WX_FOG0 + (dens - WX_FOG0) * wxAmt;
  if (wxAmt > .01) { const fg = wxKind === 'mist' ? [214, 222, 230] : snow ? [206, 214, 228] : [78, 88, 108]; scene.fog.color.lerp(cc.setRGB(fg[0] / 255, fg[1] / 255, fg[2] / 255), (wxKind === 'mist' ? .85 : snow ? .4 : .55) * wxAmt); }
  wxOv.style.background = 'rgba(22,30,50,' + (wxAmt * (storm ? .18 : wxKind === 'rain' ? .14 : wxKind === 'mist' ? .09 : .03)).toFixed(3) + ')';
  if (wxAmt > .25 && (storm || wxKind === 'rain' || snow)) { sunSprite.visible = false; ptM.count = 0; }
  if (storm && wxAmt > .5) { wxNextFlash -= dt; if (wxNextFlash <= 0) { wxNextFlash = 7 + Math.random() * 11; wxFlash = .5; if (AC) setTimeout(() => { try { rumble(); } catch (e) { } }, 300 + Math.random() * 500); } }
  if (wxFlash > 0) { wxFlash -= dt; const k = Math.max(0, wxFlash / .5); flOv.style.opacity = (k * k * .7).toFixed(2); sun.intensity += 2.6 * k * k; } else if (flOv.style.opacity !== '0') flOv.style.opacity = 0;
  if (gameFrame % 20 === 0) wInfo.textContent = WXK[wxKind][0] + ' ' + WXK[wxKind][1];
}
const _applySeasonV25 = applySeason;
applySeason = function () {
  _applySeasonV25();
  if (seasonI === 0) { treesMesh.material.color.setHex(0xffcfe0); if (window.__sak) window.__sak.material.color.setHex(0xffd8e8); }
  if (terrMat) { terrMat.color.setHex(0xffffff); terrMat.emissive.setHex(seasonI === 3 ? 0x6b7a92 : 0x000000); }
  grassM.material.color.setHex(seasonI === 3 ? 0xd8e6f4 : 0xffffff); grassM.material.emissive.setHex(seasonI === 3 ? 0x5a6478 : 0x000000);
};
applySeason();
const _progTickV25 = progTick;
progTick = function (dt) { _progTickV25(dt); weatherTick(dt); };
let photo = false;
try { pw.id = 'lvhud'; tInfo.id = 'tinfo'; } catch (e) { }
function setPhoto(v) { photo = v; document.body.classList.toggle('photo', v); todFreeze = v; }
{ const b = mkB('صورة', 46); b.addEventListener('pointerdown', e => { e.preventDefault(); setPhoto(!photo); }); }
addEventListener('keydown', e => { if (e.code === 'KeyP') setPhoto(!photo); });
document.getElementById('c').addEventListener('pointerdown', e => { if (photo) { e.preventDefault(); setPhoto(false); } }, true);
Object.assign(window.__game, { fwBurst, festGet: () => festOn, setFest: v => { festOn = v; flanM.visible = fl2M.visible = v; }, setWeather: k => { wxSet(k, true); wxForced = true; wxAmt = k === 'clear' ? 0 : 1; }, weatherGet: () => wxKind, weatherAmt: () => wxAmt, setWeatherAuto: () => { wxForced = false; }, photo: () => photo, setPhoto });

// ===== v29: لوحات الألوان — Brushland-style colour looks (hand-painted warm light) =====
const LOOKS = [
  { n: 'لوحة مرسومة', zen: 0x3f7fc4, mid: 0x9cc6e2, hor: 0xffdfae, low: 0xe0bd90, ca: 0xc8d6e6, cb: 0xfff0d2, gl: 0xffd08a,
    hemiS: 0xd6e8ff, hemiG: 0xd8b488, hemiI: 1.45, sunC: 0xfff0cc, sunI: 3.4, fillC: 0xffb184, fillI: .34, fog: 0xe2c8a2, exp: 1.15, dens: .00034,
    spr: ['rgba(255,251,240,1)', 'rgba(255,214,150,.5)', 'rgba(240,170,110,.12)'] },
  { n: 'غروب ذهبي', zen: 0x6a5a8a, mid: 0xe08a6a, hor: 0xffb066, low: 0xc98a5a, ca: 0xb87a86, cb: 0xffcf9a, gl: 0xffb04a,
    hemiS: 0xffd0a8, hemiG: 0xa87860, hemiI: 1.7, sunC: 0xffcf8a, sunI: 2.6, fillC: 0xff9a6a, fillI: .7, fog: 0xf2b98a, exp: 1.28,
    spr: ['rgba(255,240,210,1)', 'rgba(255,180,90,.55)', 'rgba(230,110,60,.14)'] },
  { n: 'ضحى صافي', zen: 0x3f8fd6, mid: 0xa8d4e8, hor: 0xeaf6ff, low: 0xcfe0c8, ca: 0xdfeaf6, cb: 0xffffff, gl: 0xd8f0ff,
    hemiS: 0xd8ecff, hemiG: 0xcfe0b0, hemiI: 2.0, sunC: 0xffffff, sunI: 3.1, fillC: 0xcfe0ff, fillI: .45, fog: 0xdff0f8, exp: 1.18,
    spr: ['rgba(255,255,255,1)', 'rgba(210,240,255,.45)', 'rgba(160,210,255,.12)'] },
  { n: 'ليل قمري', zen: 0x101a3a, mid: 0x22305a, hor: 0x4a5a8a, low: 0x2a3352, ca: 0x3a4468, cb: 0x8fa8d8, gl: 0x9fc0ff,
    hemiS: 0x8fa8e0, hemiG: 0x3a4058, hemiI: 1.0, sunC: 0xb9c8ff, sunI: 1.15, fillC: 0x6a7ac0, fillI: .5, fog: 0x2a3352, exp: 1.16,
    spr: ['rgba(240,246,255,1)', 'rgba(160,190,255,.45)', 'rgba(90,120,200,.12)'] },
  { n: 'عاصفة رمل', zen: 0xb98a4a, mid: 0xd9a86a, hor: 0xe8c48a, low: 0xb9884a, ca: 0xc99a62, cb: 0xf0d6a8, gl: 0xffcf7a,
    hemiS: 0xf0d0a0, hemiG: 0xb08050, hemiI: 1.6, sunC: 0xffd9a0, sunI: 1.9, fillC: 0xd9a86a, fillI: .6, fog: 0xd9a86a, exp: 1.22,
    spr: ['rgba(255,246,220,1)', 'rgba(230,180,110,.5)', 'rgba(180,130,80,.14)'] },
  { n: 'ساكورا بنفسجي', zen: 0x1a1f73, mid: 0x733884, hor: 0xd9669a, low: 0x8c4772, ca: 0x613380, cb: 0xcc6bb2, gl: 0x4fe8d0,
    hemiS: 0xb8a0e8, hemiG: 0xb08c92, hemiI: 1.75, sunC: 0xeee6ff, sunI: 2.5, fillC: 0xff9ac0, fillI: .8, fog: 0xb86aa6, exp: 1.3,
    spr: ['rgba(230,255,248,1)', 'rgba(110,240,215,.5)', 'rgba(60,160,190,.12)'] },
  { n: 'ملصق', zen: 0x23335c, mid: 0xc85a3a, hor: 0xf0c88a, low: 0xd4502e, ca: 0xd4502e, cb: 0xf0c88a, gl: 0xffd7a0,
    hemiS: 0xf0c88a, hemiG: 0x8a4a3a, hemiI: 2.25, sunC: 0xfff0d0, sunI: 1.35, fillC: 0xd4502e, fillI: .45, fog: 0xe8c48a, exp: 1.06, dens: .00018,
    spr: ['rgba(255,246,224,1)', 'rgba(240,180,110,.45)', 'rgba(200,90,58,.14)'] }
];
let lookI = 0;
try { const v = P.get('look'); lookI = v !== null ? (parseInt(v, 10) || 0) : (parseInt(localStorage.getItem('sakura-look') || '0', 10) || 0); } catch (e) { }
lookI = ((lookI % LOOKS.length) + LOOKS.length) % LOOKS.length;
function applyLook(i, quiet) {
  lookI = ((i % LOOKS.length) + LOOKS.length) % LOOKS.length;
  const L = LOOKS[lookI], u = skyMat.uniforms;
  u.uZen.value.setHex(L.zen); u.uMid.value.setHex(L.mid); u.uHor.value.setHex(L.hor); u.uLow.value.setHex(L.low);
  u.uCloudA.value.setHex(L.ca); u.uCloudB.value.setHex(L.cb); u.uGlow.value.setHex(L.gl);
  u.uPoster.value = L.n === 'ملصق' ? 1 : 0;
  setPoster(L.n === 'ملصق');
  hemi.color.setHex(L.hemiS); hemi.groundColor.setHex(L.hemiG);
  sun.color.setHex(L.sunC); fill.color.setHex(L.fillC);
  // تباين أعلى: ضوء شمس أقوى وظل أعمق، فالمباني بتاخد شكل بدل ما تبقى مسطحة
  baseHemi = L.hemiI * 0.72; baseSun = L.sunI * 1.45; baseFill = L.fillI * 0.75;
  hemi.intensity = L.hemiI; sun.intensity = L.sunI; fill.intensity = L.fillI;
  FOG0.setHex(L.fog);
  if (L.dens) { scene.fog.density = L.dens; WX_FOG0 = L.dens; }
  renderer.toneMappingExposure = L.exp;
  const S2 = L.spr;
  sunSprite.material.map = glowTex([[0, S2[0]], [.18, S2[1]], [.42, S2[2]], [.66, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']]);
  sunSprite.material.needsUpdate = true;
  for (const f of flares) f.material.color.setHex(L.gl);
  sunSprite.material.opacity = 0.62;
  try { localStorage.setItem('sakura-look', String(lookI)); } catch (e) { }
  if (!quiet) toast('🎨 ' + L.n);
}


// === poster pass: swap lit materials for 3-step toon (hard shadow bands), no custom shaders ===
const toonGrad = (() => {
  const d = new Uint8Array([90, 90, 90, 255, 160, 160, 160, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
const toonCache = new Map();
function toonOf(m) {
  let t = toonCache.get(m);
  if (t) return t;
  t = new THREE.MeshToonMaterial({
    color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
    vertexColors: !!m.vertexColors, map: m.map || null, gradientMap: toonGrad,
    transparent: !!m.transparent, opacity: m.opacity === undefined ? 1 : m.opacity, side: m.side,
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000)
  });
  t.userData.__orig = m; toonCache.set(m, t); return t;
}
let posterOn = false;
function setPoster(on) {
  if (on === posterOn) return;
  posterOn = on;
  scene.traverse(o => {
    if (!o.material) return;
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    const out = arr.map(m => {
      if (!m) return m;
      if (on) return (m.isMeshLambertMaterial || m.isMeshPhongMaterial) ? toonOf(m) : m;
      return (m.userData && m.userData.__orig) ? m.userData.__orig : m;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

applyLook(lookI, true);
{ const b = mkB('لون', 8); b.title = 'لوحة الألوان'; b.addEventListener('pointerdown', e => { e.preventDefault(); applyLook(lookI + 1); }); }
window.__look = applyLook; window.__looks = LOOKS.map(l => l.n); window.__lookI = () => lookI;
Object.assign(window.__game, { setLook: applyLook, looks: () => LOOKS.map(l => l.n) });
