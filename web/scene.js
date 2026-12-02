/* Yayamaz 3D sahne: kızıl panda, orman, bacası tüten ev, çiçekler ve gerçek saate bağlı gün döngüsü.
   app.js'ten window.yayamaz.getLevel() (konuşma ses düzeyi 0..1) okunur;
   window.pandaScene API'si dışarı açılır: setState(), cheer(), setTimeOverride(), headScreen. */
import * as THREE from './vendor/three.module.min.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe9ff, 18, 90);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900);

// ---------------------------------------------------------------- yardımcılar
let seed = 12345;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);

// Çizgi film gölgelendirmesi için 3 basamaklı geçiş dokusu
const toonGrad = (() => {
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: toonGrad, ...extra });
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x2a140c, side: THREE.BackSide });

const SPHERE = new THREE.SphereGeometry(1, 32, 24);

/** Elipsoid parça + koyu dış hat (duvar resmindeki gibi). */
function blob(color, pos, scale, { outline = 0.045, parent, cast = true, mat } = {}) {
  const m = new THREE.Mesh(SPHERE, mat || toon(color));
  m.position.set(...pos);
  m.scale.set(...scale);
  m.castShadow = cast;
  if (outline) {
    const o = new THREE.Mesh(SPHERE, outlineMat);
    const k = 1 + outline / Math.min(...scale);
    o.scale.setScalar(k);
    m.add(o);
  }
  (parent || scene).add(m);
  return m;
}

function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const softTex = glowTexture();

// ---------------------------------------------------------------- gökyüzü
const skyUniforms = {
  topColor: { value: new THREE.Color(0x4aa0ff) },
  horizonColor: { value: new THREE.Color(0xcfe9ff) },
  bottomColor: { value: new THREE.Color(0x9fc9a0) },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(450, 32, 16),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 bottomColor; varying vec3 vPos;
      void main(){ float h = vPos.y;
        vec3 c = h > 0.0 ? mix(horizonColor, topColor, pow(smoothstep(0.0, 0.6, h), 0.8)) : mix(horizonColor, bottomColor, smoothstep(0.0, -0.2, h));
        gl_FragColor = vec4(c, 1.0); }`,
  }),
);
scene.add(sky);

// Güneş ve ay
const sun = new THREE.Group();
sun.add(new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff4c2, fog: false })));
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
sunGlow.scale.setScalar(70);
sun.add(sunGlow);
scene.add(sun);

const moon = new THREE.Group();
moon.add(new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false })));
// küçük kraterler
for (const [x, y, r] of [[-2, 1.5, 1.2], [1.8, -1, 1.5], [0.5, 2.6, 0.8]]) {
  const c = new THREE.Mesh(new THREE.CircleGeometry(r, 16), new THREE.MeshBasicMaterial({ color: 0xd6d9ec, fog: false }));
  c.position.set(x, y, 5.9);
  moon.add(c);
}
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xaebfff, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
moonGlow.scale.setScalar(45);
moon.add(moonGlow);
scene.add(moon);

// Yıldızlar
const starGeo = new THREE.BufferGeometry();
const starPos = [];
for (let i = 0; i < 1400; i++) {
  const th = rnd() * Math.PI * 2, ph = Math.acos(rr(0.08, 1));
  starPos.push(420 * Math.sin(ph) * Math.cos(th), 420 * Math.cos(ph), 420 * Math.sin(ph) * Math.sin(th));
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

// ---------------------------------------------------------------- ışıklar
const hemi = new THREE.HemisphereLight(0xcfe9ff, 0x4d7a3a, 0.9);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
Object.assign(keyLight.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: 1, far: 60 });
keyLight.shadow.bias = -0.0015;
scene.add(keyLight, keyLight.target);
const fill = new THREE.DirectionalLight(0xffffff, 0.35); // pandanın yüzünü aydınlatan yumuşak dolgu
fill.position.set(0, 3, 10);
scene.add(fill);

// ---------------------------------------------------------------- zemin ve tepeler
const groundGeo = new THREE.CircleGeometry(160, 96);
groundGeo.rotateX(-Math.PI / 2);
{
  const p = groundGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const d = Math.hypot(x, z);
    const hill = Math.sin(x * 0.08) * Math.cos(z * 0.07) * 0.9 + Math.sin(x * 0.021 + 1) * 2.2;
    p.setY(i, d < 6 ? 0 : hill * Math.min(1, (d - 6) / 18));
  }
  groundGeo.computeVertexNormals();
}
const groundMat = toon(0x7cc26a);
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.receiveShadow = true;
scene.add(ground);

// Uzak tepeler
const hillMat = toon(0x4f8f4c);
for (const [x, z, sx, sy] of [[-60, -110, 70, 22], [40, -120, 80, 28], [110, -90, 60, 18], [-120, -70, 60, 16], [5, -150, 90, 34]]) {
  const h = new THREE.Mesh(SPHERE, hillMat);
  h.position.set(x, -4, z);
  h.scale.set(sx, sy, 30);
  scene.add(h);
}

// Patika (pandadan eve doğru)
{
  const pathMat = toon(0xd9c08f);
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const s = new THREE.Mesh(new THREE.CircleGeometry(rr(0.35, 0.55), 10), pathMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(0.4 + t * 2.8 + Math.sin(t * 5) * 0.4, 0.02 + t * 0.05, 1.2 - t * 14.5);
    s.receiveShadow = true;
    scene.add(s);
  }
}

// ---------------------------------------------------------------- ev
const HOUSE_POS = new THREE.Vector3(3.6, 0, -15);
const windowMats = [];
let smokeOrigin = new THREE.Vector3();
{
  const house = new THREE.Group();
  house.position.copy(HOUSE_POS);
  house.position.y = groundHeight(HOUSE_POS.x, HOUSE_POS.z);
  house.rotation.y = -0.45;
  scene.add(house);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 2.1), toon(0xf3e3c3));
  wall.position.y = 0.85;
  wall.castShadow = wall.receiveShadow = true;
  house.add(wall);
  // ahşap kirişler
  const beamMat = toon(0x8a5a3c);
  for (const x of [-1.27, 1.27]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1), beamMat);
    b.position.set(x, 0.85, 1.06);
    house.add(b);
  }
  // çatı (üçgen prizma)
  const shape = new THREE.Shape();
  shape.moveTo(-1.65, 0); shape.lineTo(0, 1.35); shape.lineTo(1.65, 0); shape.lineTo(-1.65, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.5, bevelEnabled: false }), toon(0xb2493a));
  roof.position.set(0, 1.7, -1.25);
  roof.castShadow = true;
  house.add(roof);
  // baca
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.0, 0.38), toon(0x9b6b55));
  chimney.position.set(0.75, 2.55, -0.3);
  house.add(chimney);
  // kapı
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.05), toon(0x7a4a30));
  door.position.set(-0.45, 0.48, 1.06);
  house.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), toon(0xffd27a));
  knob.position.set(-0.27, 0.48, 1.1);
  house.add(knob);
  // pencereler (gece yanar)
  for (const [x, y, z, ry] of [[0.6, 0.95, 1.06, 0], [1.31, 0.95, 0.3, Math.PI / 2], [-1.31, 0.95, 0.1, -Math.PI / 2]]) {
    const m = new THREE.MeshToonMaterial({ color: 0x5b7fa6, gradientMap: toonGrad, emissive: 0xffc861, emissiveIntensity: 0 });
    windowMats.push(m);
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.04), m);
    w.position.set(x, y, z);
    w.rotation.y = ry;
    house.add(w);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), beamMat);
    frame.position.set(x, y, z + (ry ? 0 : 0.02));
    frame.rotation.y = ry;
    house.add(frame);
  }
  // pencereden çıkan sıcak ışık
  const houseLight = new THREE.PointLight(0xffb85c, 0, 8, 1.5);
  houseLight.position.set(0.6, 1, 1.8);
  house.add(houseLight);
  windowMats.light = houseLight;
  house.updateMatrixWorld(true);
  smokeOrigin = chimney.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.55, 0));
  // çit
  const fenceMat = toon(0xc49a6c);
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), fenceMat);
    p.position.set(-2.2 + i * 0.55, 0.22, 2.0);
    house.add(p);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 0.05), fenceMat);
  rail.position.set(0, 0.32, 2.0);
  house.add(rail);
}

// Baca dumanı
const smokeMat = new THREE.SpriteMaterial({ map: softTex, color: 0xf0f0f0, transparent: true, opacity: 0.5, depthWrite: false });
const smoke = Array.from({ length: 14 }, (_, i) => {
  const s = new THREE.Sprite(smokeMat.clone());
  s.userData.t = i / 14;
  scene.add(s);
  return s;
});

function groundHeight(x, z) {
  const d = Math.hypot(x, z);
  const hill = Math.sin(x * 0.08) * Math.cos(z * 0.07) * 0.9 + Math.sin(x * 0.021 + 1) * 2.2;
  return d < 6 ? 0 : hill * Math.min(1, (d - 6) / 18);
}

// ---------------------------------------------------------------- ağaçlar
const trunkMat = toon(0x7a5236);
const leafMats = [toon(0x3f8f4a), toon(0x4fa356), toon(0x2f7a45), toon(0x5aa84c)];
const pineGeo = [new THREE.ConeGeometry(1, 1.4, 9), new THREE.ConeGeometry(0.8, 1.2, 9), new THREE.ConeGeometry(0.55, 1, 9)];
const roundGeo = new THREE.IcosahedronGeometry(1, 1);
function addTree(x, z, s) {
  const g = new THREE.Group();
  g.position.set(x, groundHeight(x, z), z);
  g.scale.setScalar(s);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1, 7), trunkMat);
  trunk.position.y = 0.5;
  trunk.castShadow = true;
  g.add(trunk);
  const mat = leafMats[Math.floor(rnd() * leafMats.length)];
  if (rnd() < 0.6) {
    pineGeo.forEach((geo, i) => {
      const c = new THREE.Mesh(geo, mat);
      c.position.y = 1.3 + i * 0.75;
      c.castShadow = true;
      g.add(c);
    });
  } else {
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(roundGeo, mat);
      b.position.set(rr(-0.35, 0.35), 1.6 + i * 0.35, rr(-0.3, 0.3));
      b.scale.setScalar(rr(0.7, 1.0) - i * 0.12);
      b.castShadow = true;
      g.add(b);
    }
  }
  g.rotation.y = rr(0, Math.PI * 2);
  scene.add(g);
}
for (let i = 0; i < 140; i++) {
  const x = rr(-55, 55), z = rr(-70, -6);
  if (Math.hypot(x - HOUSE_POS.x, z - HOUSE_POS.z) < 4.5) continue; // evin etrafı açık
  if (Math.abs(x - 1.5) < 3.2 && z > -14) continue; // patika ve panda görünsün
  if (Math.abs(x) < 7 && z > -9) continue;
  addTree(x, z, rr(0.9, 1.8) * (1 + Math.max(0, -z - 25) / 30));
}
// yanlarda yakın ağaçlar (çerçeve)
for (const [x, z, s] of [[-7.5, -4, 2.0], [-9.5, -8, 2.3], [8.5, -5, 2.1], [10.5, -9, 2.4], [-12, -2, 2.2], [12.5, -1, 2.0]]) addTree(x, z, s);

// ---------------------------------------------------------------- çiçekler ve çimen
{
  const count = 420;
  const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), toon(0xffffff), count);
  const centers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), toon(0xffd34d), count);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), toon(0x3d8a3a), count);
  const colors = [0xff8fb1, 0xffd1e3, 0xfff3a3, 0xb89cff, 0xffffff, 0xff9b5e, 0x9fd8ff];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let n = 0;
  while (n < count) {
    const x = rr(-16, 16), z = rr(-14, 5);
    if (Math.hypot(x, z) < 1.4) continue;
    if (Math.abs(x - (0.4 + ((1.2 - z) / 14.5) * 2.8)) < 0.6 && z < 1.4) continue; // patikada çiçek olmasın
    const h = rr(0.18, 0.4), y = groundHeight(x, z);
    m.compose(p.set(x, y + h / 2, z), q.identity(), s.set(1, h, 1));
    stems.setMatrixAt(n, m);
    const ps = rr(0.8, 1.4);
    m.compose(p.set(x, y + h, z), q, s.set(ps * 1.4, ps * 0.6, ps * 1.4));
    petals.setMatrixAt(n, m);
    petals.setColorAt(n, new THREE.Color(colors[Math.floor(rnd() * colors.length)]));
    m.compose(p.set(x, y + h + 0.04, z), q, s.set(ps, ps, ps));
    centers.setMatrixAt(n, m);
    n++;
  }
  scene.add(stems, petals, centers);

  const grassGeo = new THREE.ConeGeometry(0.05, 0.35, 4);
  const grass = new THREE.InstancedMesh(grassGeo, toon(0x5aa84c), 900);
  for (let i = 0; i < 900; i++) {
    const x = rr(-18, 18), z = rr(-16, 6);
    m.compose(p.set(x, groundHeight(x, z) + 0.15, z), q.setFromEuler(new THREE.Euler(rr(-0.3, 0.3), 0, rr(-0.3, 0.3))), s.set(1, rr(0.6, 1.4), 1));
    grass.setMatrixAt(i, m);
  }
  scene.add(grass);
}

// Ateş böcekleri (gece) ve kelebekler (gündüz)
const fireflyGeo = new THREE.BufferGeometry();
const ffBase = [];
for (let i = 0; i < 60; i++) ffBase.push(rr(-12, 12), rr(0.3, 2.5), rr(-14, 3));
fireflyGeo.setAttribute('position', new THREE.Float32BufferAttribute(ffBase.slice(), 3));
const fireflyMat = new THREE.PointsMaterial({ map: softTex, color: 0xfff27a, size: 0.35, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
scene.add(fireflies);

const butterflies = [0xffb3d1, 0xfff07a, 0xa8d8ff].map((c, i) => {
  const g = new THREE.Group();
  const wingGeo = new THREE.CircleGeometry(0.12, 12);
  const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true });
  const l = new THREE.Mesh(wingGeo, mat), r = new THREE.Mesh(wingGeo, mat);
  l.position.x = -0.1; r.position.x = 0.1;
  const lw = new THREE.Group(), rw = new THREE.Group();
  lw.add(l); rw.add(r);
  g.add(lw, rw);
  g.userData = { lw, rw, phase: i * 2.1, cx: [-3, 2.5, 4][i], cz: [-2, -4, 0.5][i] };
  scene.add(g);
  return g;
});

// ---------------------------------------------------------------- KIZIL PANDA
const C = {
  orange: 0xd8622a, orangeLight: 0xe9894a, dark: 0x4a241a, white: 0xfbf1e4,
  rust: 0x9a3a1c, pink: 0xf2a08a, black: 0x1c100b, tongue: 0xf07b86, mouthIn: 0x5b1b1e,
};
const panda = new THREE.Group();
scene.add(panda);

// bacaklar ve ayaklar
for (const sx of [-1, 1]) {
  blob(C.dark, [sx * 0.36, 0.42, 0.02], [0.33, 0.42, 0.33], { parent: panda });
  blob(C.dark, [sx * 0.38, 0.13, 0.16], [0.31, 0.17, 0.4], { parent: panda });
}
// gövde ve göğüs
const body = blob(C.orange, [0, 0.98, 0], [0.74, 0.82, 0.6], { parent: panda });
blob(C.orangeLight, [0, 1.0, 0.33], [0.48, 0.6, 0.34], { parent: panda, outline: 0 });

// kuyruk (halkalı)
const tail = new THREE.Group();
tail.position.set(0.35, 0.55, -0.45);
panda.add(tail);
{
  const pts = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    pts.push([0.15 + Math.sin(t * 1.8) * 0.55, t * 1.25, -t * 0.25 - Math.sin(t * 3) * 0.08, 0.2 + Math.sin(t * Math.PI) * 0.1]);
  }
  pts.forEach(([x, y, z, r], i) => blob(i % 2 ? C.rust : C.orange, [x, y, z], [r, r * 0.95, r], { parent: tail, outline: i === 0 ? 0.04 : 0.03 }));
}

// kollar (omuzdan döner)
function makeArm(side) {
  const pivot = new THREE.Group();
  pivot.position.set(side * 0.58, 1.42, 0.06);
  panda.add(pivot);
  blob(C.dark, [0, -0.36, 0], [0.19, 0.42, 0.19], { parent: pivot });
  const paw = blob(C.dark, [0, -0.78, 0.02], [0.2, 0.17, 0.17], { parent: pivot });
  // pati yastıkçığı (avuç içi)
  const pad = blob(C.pink, [0, -0.1, 0.72], [0.55, 0.5, 0.3], { parent: paw, outline: 0 });
  for (const [x, y] of [[-0.55, 0.5], [0, 0.72], [0.55, 0.5]]) blob(C.pink, [x, y, 0.75], [0.2, 0.2, 0.15], { parent: paw, outline: 0 });
  pad.castShadow = false;
  return pivot;
}
const armL = makeArm(-1), armR = makeArm(1);

// kafa
const head = new THREE.Group();
head.position.set(0, 1.98, 0.05);
panda.add(head);
blob(C.orange, [0, 0, 0], [0.8, 0.68, 0.66], { parent: head });
// yüzdeki beyaz alanlar
blob(C.white, [0, -0.2, 0.43], [0.42, 0.28, 0.3], { parent: head, outline: 0 });
for (const sx of [-1, 1]) {
  blob(C.white, [sx * 0.42, -0.1, 0.38], [0.24, 0.2, 0.18], { parent: head, outline: 0 });
  blob(C.white, [sx * 0.23, 0.22, 0.56], [0.12, 0.08, 0.06], { parent: head, outline: 0 }); // kaşlar
}
// kulaklar
const ears = [];
for (const sx of [-1, 1]) {
  const ear = new THREE.Group();
  ear.position.set(sx * 0.52, 0.56, 0.02);
  ear.rotation.z = -sx * 0.42;
  ear.scale.setScalar(1.35);
  head.add(ear);
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 20), toon(C.white));
  outer.scale.z = 0.5;
  const outerLine = new THREE.Mesh(outer.geometry, outlineMat);
  outerLine.scale.setScalar(1.12);
  outer.add(outerLine);
  const mid = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 20), toon(C.orange));
  mid.scale.z = 0.5; mid.position.set(0, -0.02, -0.03);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 16), toon(C.dark));
  inner.scale.z = 0.4; inner.position.set(0, -0.04, 0.07);
  ear.add(outer, mid, inner);
  ears.push(ear);
}
// gözler: mutlu kapalı (^ ^) ve açık
const happyEyes = new THREE.Group(), openEyes = new THREE.Group();
head.add(happyEyes, openEyes);
const eyeDark = new THREE.MeshBasicMaterial({ color: C.black });
for (const sx of [-1, 1]) {
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.034, 8, 20, Math.PI), eyeDark);
  arc.position.set(sx * 0.22, 0.04, 0.66);
  arc.rotation.x = -0.25;
  happyEyes.add(arc);
  const eye = new THREE.Mesh(SPHERE, eyeDark);
  eye.scale.set(0.085, 0.105, 0.05);
  eye.position.set(sx * 0.22, 0.04, 0.64);
  const shine = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  shine.scale.set(0.35, 0.3, 0.3);
  shine.position.set(0.3, 0.35, 0.8);
  eye.add(shine);
  openEyes.add(eye);
}
openEyes.visible = false;
// burun
blob(C.black, [0, -0.08, 0.7], [0.085, 0.058, 0.055], { parent: head, outline: 0, mat: new THREE.MeshToonMaterial({ color: C.black, gradientMap: toonGrad }) });
// ağız: koyu iç + pembe dil; konuşurken açılır
const mouth = new THREE.Group();
mouth.position.set(0, -0.25, 0.64);
head.add(mouth);
const mouthIn = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: C.mouthIn }));
mouthIn.scale.set(0.12, 0.08, 0.05);
const tongue = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: C.tongue }));
tongue.scale.set(0.7, 0.45, 0.6);
tongue.position.set(0, -0.45, 0.45);
mouthIn.add(tongue);
mouth.add(mouthIn);
// gülümseme çizgisi (w şekli)
for (const sx of [-1, 1]) {
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 14, Math.PI), eyeDark);
  lip.position.set(sx * 0.06, 0.09, 0.03);
  lip.rotation.z = Math.PI;
  mouth.add(lip);
}
// yanak allığı
for (const sx of [-1, 1]) {
  const blush = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff7f8f, transparent: true, opacity: 0.45, depthWrite: false }));
  blush.scale.set(0.22, 0.14, 1);
  blush.position.set(sx * 0.42, -0.16, 0.58);
  head.add(blush);
}

panda.traverse((o) => { if (o.isMesh && o.material !== outlineMat) o.castShadow = true; });

// panda altında yumuşak gölge lekesi (gölge haritası yetersizse de dursun)
{
  const blobShadow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(0,0,0,0.35)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }));
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.y = 0.01;
  scene.add(blobShadow);
}

// ---------------------------------------------------------------- gün döngüsü
// saat: gökyüzü üst, ufuk, güneş ışığı rengi, ışık şiddeti, ortam ışığı, zemin tonu
const KEYS = [
  [0, 0x070c26, 0x1a2550, 0x8fa8ff, 0.35, 0.35, 0x2c4a3a],
  [4.8, 0x0e1438, 0x2e2c5c, 0x8fa8ff, 0.32, 0.35, 0x2c4a3a],
  [5.8, 0x2c3a78, 0xc77c8a, 0xff9e7a, 0.5, 0.5, 0x4f7a4a],
  [6.8, 0x5c86cf, 0xffb27a, 0xffb27a, 0.95, 0.7, 0x6aa85c],
  [8.5, 0x5fa9f5, 0xd6ecff, 0xfff1d6, 1.35, 0.9, 0x7cc26a],
  [13, 0x3f97f5, 0xfff0c4, 0xfff0c0, 1.7, 1.05, 0x8acb66],
  [16.5, 0x4f9fea, 0xffe1a8, 0xffd9a0, 1.35, 0.9, 0x86c262],
  [18.3, 0x3c4f96, 0xff8a4c, 0xff7a3d, 1.0, 0.65, 0x6d9a50],
  [19.4, 0x1d245a, 0xb2507c, 0xc56a8a, 0.5, 0.45, 0x41643f],
  [20.6, 0x0a1030, 0x22305e, 0x8fa8ff, 0.36, 0.36, 0x2c4a3a],
  [24, 0x070c26, 0x1a2550, 0x8fa8ff, 0.35, 0.35, 0x2c4a3a],
];
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
const lerpHex = (a, b, t, out) => out.copy(tmpA.set(a)).lerp(tmpB.set(b), t);
let timeOverride = null;

function currentHour() {
  if (timeOverride != null) return timeOverride;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}
function nightFactor(h) {
  if (h >= 21 || h < 4.8) return 1;
  if (h < 6.5) return 1 - (h - 4.8) / 1.7;
  if (h > 19) return (h - 19) / 2;
  return 0;
}

const skyTop = new THREE.Color(), skyHor = new THREE.Color(), lightCol = new THREE.Color(), groundCol = new THREE.Color();
function applyTime(h) {
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = THREE.MathUtils.smoothstep(h, a[0], b[0]);
  lerpHex(a[1], b[1], t, skyTop);
  lerpHex(a[2], b[2], t, skyHor);
  lerpHex(a[3], b[3], t, lightCol);
  lerpHex(a[6], b[6], t, groundCol);
  const inten = THREE.MathUtils.lerp(a[4], b[4], t);
  const amb = THREE.MathUtils.lerp(a[5], b[5], t);

  skyUniforms.topColor.value.copy(skyTop);
  skyUniforms.horizonColor.value.copy(skyHor);
  skyUniforms.bottomColor.value.copy(groundCol).multiplyScalar(0.8);
  scene.fog.color.copy(skyHor).lerp(skyTop, 0.25);
  hemi.color.copy(skyHor).lerp(new THREE.Color(0xffffff), 0.3);
  hemi.groundColor.copy(groundCol).multiplyScalar(0.6);
  hemi.intensity = amb;
  groundMat.color.copy(groundCol);

  const night = nightFactor(h);
  // güneş yayı 6:15 doğar, 18:45 batar
  const sunT = (h - 6.25) / 12.5;
  const sunA = sunT * Math.PI;
  sun.position.set(Math.cos(Math.PI - sunA) * 260, Math.sin(sunA) * 190 - 15, -300);
  sun.visible = sunT > -0.08 && sunT < 1.08;
  sunGlow.material.color.copy(lightCol);
  // ay geceleyin karşı yayda
  let moonT = ((h + 24 - 18.75) % 24) / 11.5;
  const moonA = moonT * Math.PI;
  moon.position.set(Math.cos(Math.PI - moonA) * 130, Math.sin(moonA) * 80 + 22, -280);
  moon.visible = moonT >= 0 && moonT <= 1.05 && night > 0.05;

  const lightSrc = night > 0.5 ? moon.position : sun.position;
  keyLight.position.copy(lightSrc).normalize().multiplyScalar(30);
  keyLight.position.y = Math.max(keyLight.position.y, 6);
  keyLight.color.copy(night > 0.5 ? new THREE.Color(0x9fb4ff) : lightCol);
  keyLight.intensity = inten;
  fill.intensity = 0.25 + (1 - night) * 0.15;

  starMat.opacity = night * 0.95;
  fireflyMat.opacity = night * 0.9;
  for (const m of windowMats) m.emissiveIntensity = 0.15 + night * 1.6;
  windowMats.light.intensity = night * 6;
  butterflies.forEach((b) => { b.visible = night < 0.3; });
  smokeMat.color.set(night > 0.5 ? 0x9aa3c2 : 0xf2f2f2);
  return night;
}

// ---------------------------------------------------------------- durum ve animasyon
let state = 'idle';
let cheerUntil = performance.now() + 2600; // açılışta sevinçle selam versin
let mouthOpen = 0.25;
let blinkAt = 0;
const lookTarget = new THREE.Vector2();

function setState(s) {
  if (s === 'wake') s = 'idle';
  state = s;
}

const clock = new THREE.Clock();
const headWorld = new THREE.Vector3();
const api = {
  setState,
  cheer(ms = 2200) { cheerUntil = performance.now() + ms; },
  setTimeOverride(h) { timeOverride = h == null || h === '' ? null : Number(h); applyTime(currentHour()); },
  hour: () => currentHour(),
  headScreen: { x: 0.5, y: 0.3 },
};
window.pandaScene = api;

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const now = performance.now();
  const h = currentHour();
  const night = applyTime(h);

  // nefes
  body.scale.y = 0.82 * (1 + Math.sin(t * 2) * 0.012);
  panda.position.y = Math.max(0, Math.sin(t * 2) * 0.01);

  // kuyruk sallanır
  tail.rotation.z = Math.sin(t * 1.3) * 0.12;
  tail.rotation.y = Math.sin(t * 0.9) * 0.15;

  const cheering = now < cheerUntil;
  // kollar
  let lZ, rZ, lX = 0, rX = 0;
  if (cheering) {
    lZ = -2.5 + Math.sin(t * 9) * 0.12; rZ = 2.5 - Math.sin(t * 9 + 1) * 0.12; lX = -0.2; rX = -0.2;
  } else if (state === 'thinking') {
    lZ = -0.25; rZ = 2.3; rX = -1.2; // patisini çenesine götürür
  } else if (state === 'speaking') {
    lZ = -0.45 - Math.max(0, Math.sin(t * 3)) * 0.35; rZ = 0.45 + Math.max(0, Math.sin(t * 3 + 2)) * 0.35; lX = -0.35; rX = -0.35;
  } else if (state === 'listening') {
    lZ = -0.35; rZ = 0.35; lX = -0.5; rX = -0.5;
  } else {
    lZ = -0.28 - Math.sin(t * 1.5) * 0.03; rZ = 0.28 + Math.sin(t * 1.5) * 0.03;
  }
  const k = 1 - Math.pow(0.001, dt);
  armL.rotation.z += (lZ - armL.rotation.z) * k; armL.rotation.x += (lX - armL.rotation.x) * k;
  armR.rotation.z += (rZ - armR.rotation.z) * k; armR.rotation.x += (rX - armR.rotation.x) * k;

  // kafa
  let hx = Math.sin(t * 0.7) * 0.04, hy = Math.sin(t * 0.37) * 0.18, hz = Math.sin(t * 0.5) * 0.04;
  if (state === 'listening') { hz = 0.18; hy = lookTarget.x * 0.2; hx = 0.05; }
  else if (state === 'thinking') { hx = -0.22; hy = 0.35 + Math.sin(t * 2) * 0.05; hz = -0.1; }
  else if (state === 'speaking') { hx = Math.sin(t * 5) * 0.05; hy = Math.sin(t * 1.3) * 0.1; hz = Math.sin(t * 2.1) * 0.04; }
  else if (cheering) { hx = -0.12; hz = Math.sin(t * 6) * 0.08; }
  head.rotation.x += (hx - head.rotation.x) * k;
  head.rotation.y += (hy - head.rotation.y) * k;
  head.rotation.z += (hz - head.rotation.z) * k;

  // kulaklar: dinlerken dikilir, arada kıpırdar
  ears.forEach((e, i) => {
    const sx = i ? 1 : -1;
    const target = (state === 'listening' ? -0.2 : -0.45) * sx + (Math.sin(t * 7 + i) > 0.97 ? 0.15 * sx : 0);
    e.rotation.z += (target - e.rotation.z) * k;
  });

  // gözler: dinlerken/düşünürken açık ve göz kırpar; mutluyken ^ ^
  const eyesOpen = state === 'listening' || state === 'thinking' || state === 'error';
  happyEyes.visible = !eyesOpen;
  openEyes.visible = eyesOpen;
  if (eyesOpen) {
    if (now > blinkAt) blinkAt = now + 2500 + Math.random() * 2500;
    const blink = blinkAt - now < 120 ? 0.15 : 1;
    openEyes.children.forEach((e) => { e.scale.y = 0.105 * blink; });
    openEyes.position.y = state === 'thinking' ? 0.03 : 0;
  }

  // ağız: konuşurken ses düzeyiyle açılır
  let target = cheering ? 0.9 : 0.35;
  if (state === 'speaking') {
    const lvl = window.yayamaz?.getLevel?.();
    target = lvl != null ? 0.15 + Math.min(1, lvl * 2.2) * 1.1 : 0.2 + Math.abs(Math.sin(t * 13)) * 0.7 * (0.6 + 0.4 * Math.sin(t * 3.1));
  } else if (state === 'thinking') target = 0.12;
  else if (state === 'listening') target = 0.2;
  mouthOpen += (target - mouthOpen) * Math.min(1, dt * 18);
  mouthIn.scale.y = 0.03 + mouthOpen * 0.1;
  mouthIn.position.y = -mouthOpen * 0.03;

  // duman
  for (const s of smoke) {
    s.userData.t = (s.userData.t + dt * 0.08) % 1;
    const u = s.userData.t;
    s.position.set(smokeOrigin.x + Math.sin(u * 6 + t * 0.5) * 0.25 + u * 1.2, smokeOrigin.y + u * 4.5, smokeOrigin.z - u * 0.5);
    s.scale.setScalar(0.35 + u * 1.6);
    s.material.opacity = Math.sin(u * Math.PI) * 0.55;
  }

  // ateş böcekleri
  if (night > 0.02) {
    const pos = fireflyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, ffBase[i * 3] + Math.sin(t * 0.6 + i) * 0.6, ffBase[i * 3 + 1] + Math.sin(t * 0.9 + i * 2) * 0.3, ffBase[i * 3 + 2] + Math.cos(t * 0.5 + i) * 0.6);
    }
    pos.needsUpdate = true;
    fireflyMat.size = 0.3 + Math.sin(t * 3) * 0.05;
  }
  // kelebekler
  for (const b of butterflies) {
    if (!b.visible) continue;
    const { lw, rw, phase, cx, cz } = b.userData;
    const flap = Math.sin(t * 18 + phase) * 1.1;
    lw.rotation.y = flap; rw.rotation.y = -flap;
    b.position.set(cx + Math.sin(t * 0.4 + phase) * 2.2, 0.9 + Math.sin(t * 1.3 + phase) * 0.35, cz + Math.cos(t * 0.33 + phase) * 1.6);
    b.rotation.y = t * 0.4 + phase;
  }
  stars.rotation.y = t * 0.002;

  // kamera hafif nefes alır ve imlece göre kayar
  camera.position.x += (lookTarget.x * 0.35 + Math.sin(t * 0.15) * 0.1 - camera.position.x) * 0.03;
  camera.position.y += (camBaseY + lookTarget.y * 0.15 - camera.position.y) * 0.03;
  camera.lookAt(0, camLookY, 0);

  // konuşma balonu için kafanın ekran konumu
  head.getWorldPosition(headWorld);
  headWorld.y += 0.85;
  headWorld.project(camera);
  api.headScreen.x = (headWorld.x + 1) / 2;
  api.headScreen.y = (1 - headWorld.y) / 2;

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

// ---------------------------------------------------------------- boyutlandırma ve etkileşim
let camBaseY = 1.7, camLookY = 1.55;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const portrait = w / h < 0.8;
  camera.fov = portrait ? 50 : 40;
  // dikey ekranda panda biraz daha uzakta dursun ki ev ve orman da görünsün
  const dist = portrait ? 8.4 : 9.2;
  camera.position.z = dist;
  camBaseY = portrait ? 2.0 : 1.9;
  camLookY = portrait ? 1.9 : 1.45;
  camera.position.y = camBaseY;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('pointermove', (e) => {
  lookTarget.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
});

// pandaya dokununca: sevinir ve dinlemeye başlar
const ray = new THREE.Raycaster();
canvas.addEventListener('click', (e) => {
  const p = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(p, camera);
  if (ray.intersectObject(panda, true).length) {
    api.cheer(1400);
    document.getElementById('core')?.click();
  }
});

applyTime(currentHour());
requestAnimationFrame(animate);
document.body.classList.add('scene-ready');
