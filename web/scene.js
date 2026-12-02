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

// ---------------------------------------------------------------- KIZIL PANDA (gerçekçi, tüylü)
// Her parça: renkleri yüzeye boyanmış bir "deri" + üstünde katman katman tüy kabukları
// (shell texturing). Kabuklar tek çizimde, örnekleme (instancing) ile çizilir.
const C = {
  rust: 0xb8481b, rustLight: 0xdc7638, rustDeep: 0x83300f, dark: 0x26120b, darkWarm: 0x44200f,
  white: 0xfffaf2, buff: 0xcf8a4e, tear: 0x7c2a12, black: 0x0d0705, tongue: 0xd9707a, mouthIn: 0x3a1214,
};
const col = (hex) => new THREE.Color(hex);
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const SHELLS = IS_MOBILE ? 12 : 20;
const FUR_SPHERE = new THREE.SphereGeometry(1, 40, 30);

const shellIndex = new THREE.InstancedBufferAttribute(new Float32Array(SHELLS).map((_, i) => (i + 1) / SHELLS), 1);
const FUR_VERT = `
attribute float shell;
uniform float furLen; uniform vec3 invScale; uniform float droop;
varying float vShell; varying vec2 vFurUv;`;
const FUR_FRAG = `
uniform vec2 furDensity; uniform float tipLight;
varying float vShell; varying vec2 vFurUv;
float fhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;

function paintedSphere(paint) {
  const g = FUR_SPHERE.clone();
  const n = g.attributes.normal, c = new Float32Array(n.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    const k = paint(v);
    c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function furMaterial(scale, { len, density, droop }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const avg = (scale[0] + scale[1] + scale[2]) / 3;
  const uniforms = {
    furLen: { value: len },
    invScale: { value: new THREE.Vector3(1 / scale[0], 1 / scale[1], 1 / scale[2]) },
    droop: { value: droop },
    furDensity: { value: new THREE.Vector2(2 * Math.PI * avg * density, Math.PI * avg * density) },
    tipLight: { value: 1.3 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${FUR_VERT}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vShell = shell; vFurUv = uv;
        transformed += normal * invScale * furLen * shell;
        transformed.y -= droop * shell * shell * invScale.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FUR_FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 g = vFurUv * furDensity;
        vec2 cell = floor(g);
        float r = fhash(cell);
        vec2 f = fract(g) - 0.5 + (vec2(fhash(cell + 7.1), fhash(cell + 3.3)) - 0.5) * 0.6;
        float strandLen = 0.45 + 0.55 * r;
        if (vShell > strandLen) discard;
        if (length(f) > 0.5 * (1.0 - vShell / strandLen) + 0.04) discard;
        diffuseColor.rgb *= mix(0.62, tipLight, vShell / strandLen) * (0.85 + 0.3 * fhash(cell + 1.7));`);
  };
  m.customProgramCacheKey = () => 'fur-shell';
  return m;
}

/** Tüylü elipsoid parça. paint(n): yüzey normaline göre renk. */
function furPart(paint, pos, scale, { parent = panda, len = 0.05, density = 70, droop = 0.0 } = {}) {
  const geo = paintedSphere(paint);
  const skin = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, color: 0x9a9a9a }));
  skin.position.set(...pos);
  skin.scale.set(...scale);
  skin.castShadow = true;
  const sg = new THREE.InstancedBufferGeometry().copy(geo);
  sg.instanceCount = SHELLS;
  sg.setAttribute('shell', shellIndex);
  const shells = new THREE.Mesh(sg, furMaterial(scale, { len, density, droop }));
  shells.frustumCulled = false;
  skin.add(shells);
  parent.add(skin);
  return skin;
}
const solid = (hex) => { const c = col(hex); return () => c; };
const near = (n, x, y, z, r) => { const d = Math.hypot(n.x - x, n.y - y, n.z - z); return d < r ? 1 - d / r : 0; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const panda = new THREE.Group();
scene.add(panda);

// bacaklar ve ayaklar: siyaha yakın koyu kahve
for (const sx of [-1, 1]) {
  furPart((n) => col(C.dark).lerp(col(C.darkWarm), smooth(0.2, 1, n.y) * 0.6), [sx * 0.36, 0.42, 0.02], [0.33, 0.42, 0.33], { len: 0.05 });
  furPart(solid(C.dark), [sx * 0.38, 0.13, 0.16], [0.31, 0.17, 0.4], { len: 0.03 });
}
// gövde: sırt ve omuzlar kızıl, göğüs ve karın koyu (gerçek kızıl pandalardaki gibi)
const body = furPart((n) => {
  const belly = smooth(0.2, 0.75, n.z) * smooth(0.2, -0.45, n.y);
  return col(C.rust).lerp(col(C.rustLight), smooth(0.3, 0.9, n.y) * 0.5).lerp(col(C.dark), Math.min(1, belly * 1.4));
}, [0, 0.98, 0], [0.74, 0.82, 0.6], { len: 0.07, density: 42 });

// kuyruk: kızıl ve açık ton halkalar, ucu koyu
const tail = new THREE.Group();
tail.position.set(0.35, 0.55, -0.45);
panda.add(tail);
{
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const r = 0.2 + Math.sin(t * Math.PI) * 0.1;
    const hex = i === 8 ? C.darkWarm : i % 2 ? C.buff : C.rust;
    furPart(solid(hex), [0.15 + Math.sin(t * 1.8) * 0.55, t * 1.25, -t * 0.25 - Math.sin(t * 3) * 0.08], [r, r * 0.95, r], { parent: tail, len: 0.1, density: 40, droop: 0.02 });
  }
}

// kollar (omuzdan döner): koyu, omuz başı kızıla döner
function makeArm(side) {
  const pivot = new THREE.Group();
  pivot.position.set(side * 0.58, 1.42, 0.06);
  panda.add(pivot);
  furPart((n) => col(C.dark).lerp(col(C.rustDeep), smooth(0.55, 0.95, n.y)), [0, -0.36, 0], [0.19, 0.42, 0.19], { parent: pivot, len: 0.045 });
  furPart(solid(C.dark), [0, -0.78, 0.02], [0.2, 0.17, 0.17], { parent: pivot, len: 0.03 });
  return pivot;
}
const armL = makeArm(-1), armR = makeArm(1);

// kafa: kızıl, beyaz ağız-yanak-kaş lekeleri ve gözden ağza inen "gözyaşı" izleri
const head = new THREE.Group();
head.position.set(0, 1.98, 0.05);
panda.add(head);
const segDist = (n, a, b) => {
  const ab = b.clone().sub(a), t = Math.min(1, Math.max(0, n.clone().sub(a).dot(ab) / ab.lengthSq()));
  return n.distanceTo(a.clone().addScaledVector(ab, t));
};
const tearA = [-1, 1].map((sx) => [new THREE.Vector3(sx * 0.3, 0.06, 0.95).normalize(), new THREE.Vector3(sx * 0.2, -0.5, 0.84).normalize()]);
furPart((n) => {
  let c = col(C.rust).lerp(col(C.rustLight), smooth(0.1, 0.8, n.y) * 0.6);
  let w = near(n, 0, -0.42, 0.9, 0.5) * 2.2;                              // ağız çevresi
  for (const sx of [-1, 1]) {
    w = Math.max(w, near(n, sx * 0.72, -0.22, 0.66, 0.42) * 2.4);           // yanaklar
    w = Math.max(w, near(n, sx * 0.3, 0.36, 0.88, 0.17) * 2.6);             // kaşlar
  }
  c = c.lerp(col(C.white), Math.min(1, w));
  for (const [a, b] of tearA) {
    const d = segDist(n, a, b);
    if (d < 0.13) c = c.lerp(col(C.tear), smooth(0.13, 0.06, d));
  }
  return c.lerp(col(C.rustDeep), smooth(-0.6, -0.95, n.y) * 0.7);           // çene altı
}, [0, 0, 0], [0.8, 0.68, 0.66], { parent: head, len: 0.04, density: 55 });
// burun-ağız çıkıntısı (beyaz, kısa tüylü)
furPart((n) => col(C.white).lerp(col(0xd9cfc2), smooth(0, -0.8, n.y)), [0, -0.2, 0.43], [0.36, 0.25, 0.3], { parent: head, len: 0.02, density: 70 });

// kulaklar: kenarları uzun beyaz tüylü, içi koyu kızıl, arkası koyu
const ears = [];
for (const sx of [-1, 1]) {
  const ear = new THREE.Group();
  ear.position.set(sx * 0.5, 0.5, -0.02);
  ear.rotation.z = -sx * 0.42;
  head.add(ear);
  furPart((n) => {
    if (n.z < -0.2) return col(C.darkWarm);
    return col(C.rustDeep).lerp(col(C.white), smooth(0.55, 0.85, Math.hypot(n.x, n.y)));
  }, [0, 0.16, 0], [0.2, 0.26, 0.07], { parent: ear, len: 0.07, density: 60, droop: 0.01 });
  ears.push(ear);
}

// gözler: parlak koyu kahve, göz kırpar; sevinince kısılır
const happyEyes = new THREE.Group(), openEyes = new THREE.Group();
head.add(happyEyes, openEyes);
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a0b06, roughness: 0.12, metalness: 0.1 });
const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
for (const sx of [-1, 1]) {
  const eye = new THREE.Mesh(SPHERE, eyeMat);
  eye.scale.set(0.075, 0.07, 0.05);
  eye.position.set(sx * 0.24, 0.05, 0.62);
  const shine = new THREE.Mesh(SPHERE, shineMat);
  shine.scale.set(0.22, 0.22, 0.2);
  shine.position.set(0.35, 0.4, 0.85);
  eye.add(shine);
  openEyes.add(eye);
}
// burun: geniş, nemli parlak siyah
const nose = new THREE.Mesh(SPHERE, new THREE.MeshStandardMaterial({ color: C.black, roughness: 0.25 }));
nose.scale.set(0.1, 0.06, 0.06);
nose.position.set(0, -0.08, 0.72);
head.add(nose);
// ağız: koyu iç + dil; konuşurken açılır
const mouth = new THREE.Group();
mouth.position.set(0, -0.33, 0.68);
mouth.rotation.x = 0.45;
head.add(mouth);
const mouthIn = new THREE.Mesh(SPHERE, new THREE.MeshStandardMaterial({ color: C.mouthIn, roughness: 0.6 }));
mouthIn.scale.set(0.1, 0.08, 0.04);
const tongue = new THREE.Mesh(SPHERE, new THREE.MeshStandardMaterial({ color: C.tongue, roughness: 0.4 }));
tongue.scale.set(0.7, 0.45, 0.6);
tongue.position.set(0, -0.45, 0.45);
mouthIn.add(tongue);
mouth.add(mouthIn);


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
  hemi.groundColor.copy(groundCol).lerp(new THREE.Color(0x9a8f84), 0.55).multiplyScalar(0.6);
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
  moon.position.set(Math.cos(Math.PI - moonA) * 130, Math.sin(moonA) * 62 + 16, -280);
  moon.visible = moonT >= 0 && moonT <= 1.05 && night > 0.05;

  const lightSrc = night > 0.5 ? moon.position : sun.position;
  keyLight.position.copy(lightSrc).normalize().multiplyScalar(30);
  keyLight.position.y = Math.max(keyLight.position.y, 6);
  keyLight.color.copy(night > 0.5 ? new THREE.Color(0x9fb4ff) : lightCol);
  keyLight.intensity = inten;
  fill.intensity = 0.45 + (1 - night) * 0.5;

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

  // gözler: her zaman açık ve doğal aralıklarla kırpar; sevinince kısılır
  if (now > blinkAt) blinkAt = now + 2200 + Math.random() * 3000;
  let lid = blinkAt - now < 130 ? 0.1 : 1;
  if (cheering) lid = Math.min(lid, 0.35);
  openEyes.children.forEach((e) => { e.scale.y += (0.07 * lid - e.scale.y) * Math.min(1, dt * 30); });
  openEyes.position.y = state === 'thinking' ? 0.02 : 0;

  // ağız: konuşurken ses düzeyiyle açılır
  let target = cheering ? 0.7 : 0.05;
  if (state === 'speaking') {
    const lvl = window.yayamaz?.getLevel?.();
    target = lvl != null ? 0.15 + Math.min(1, lvl * 2.2) * 1.1 : 0.2 + Math.abs(Math.sin(t * 13)) * 0.7 * (0.6 + 0.4 * Math.sin(t * 3.1));
  } else if (state === 'thinking') target = 0.12;
  else if (state === 'listening') target = 0.2;
  mouthOpen += (target - mouthOpen) * Math.min(1, dt * 18);
  mouthIn.scale.y = 0.015 + mouthOpen * 0.09;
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
