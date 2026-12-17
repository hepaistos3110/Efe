// Husky karelerini SVG olarak çizer ve Playwright ile PNG'ye çevirir.
// Kullanım: node art/draw.js  (husky-widget klasöründen)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'app', 'src', 'main', 'res', 'drawable-nodpi');
const PREVIEW = path.join(__dirname, 'preview');

const GRAY = 'url(#gray)', WHITE = 'url(#white)', INK = '#22252b', PINK = '#ffb3c1';

const defs = `
<defs>
  <radialGradient id="gray" cx="45%" cy="30%" r="75%">
    <stop offset="0" stop-color="#7d8594"/><stop offset="0.6" stop-color="#4b525e"/><stop offset="1" stop-color="#30353d"/>
  </radialGradient>
  <radialGradient id="white" cx="45%" cy="35%" r="70%">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.75" stop-color="#f1f3f7"/><stop offset="1" stop-color="#d6dae2"/>
  </radialGradient>
  <radialGradient id="eye" cx="40%" cy="35%" r="70%">
    <stop offset="0" stop-color="#6b4a2f"/><stop offset="0.55" stop-color="#3a2516"/><stop offset="1" stop-color="#140c07"/>
  </radialGradient>
</defs>`;

function eyes(kind) {
  if (kind === 'blink') {
    return [-42, 42].map(x => `<path d="M${x - 18} 8 Q${x} 18 ${x + 18} 8" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`).join('');
  }
  if (kind === 'happy') {
    return [-42, 42].map(x => `<path d="M${x - 18} 12 Q${x} -8 ${x + 18} 12" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`).join('');
  }
  return [-42, 42].map(x => `
    <circle cx="${x}" cy="5" r="21" fill="url(#eye)"/>
    <circle cx="${x - 7}" cy="-3" r="7.5" fill="#fff"/>
    <circle cx="${x + 8}" cy="12" r="3.5" fill="#fff" opacity="0.85"/>`).join('');
}

function head({ eyes: e = 'open', tongue = false, tilt = 0 }) {
  const ear = s => `
    <path transform="scale(${s},1)" d="M-95 -30 Q-98 -110 -66 -142 Q-40 -110 -18 -80 Z" fill="${GRAY}" stroke="#2a2e35" stroke-width="2"/>
    <path transform="scale(${s},1)" d="M-80 -48 Q-82 -100 -64 -120 Q-48 -98 -36 -80 Z" fill="${PINK}" opacity="0.9"/>`;
  return `
  <g transform="rotate(${tilt})">
    ${ear(1)}${ear(-1)}
    <ellipse cx="0" cy="0" rx="112" ry="96" fill="${GRAY}"/>
    <path d="M-104 20 Q-100 -14 -70 -22 Q-40 -26 -20 -12 Q0 -40 20 -12 Q40 -26 70 -22 Q100 -14 104 20 Q100 96 0 98 Q-100 96 -104 20 Z" fill="${WHITE}"/>
    <ellipse cx="0" cy="-50" rx="13" ry="38" fill="${WHITE}"/>
    <ellipse cx="-44" cy="-40" rx="17" ry="11" fill="${WHITE}"/>
    <ellipse cx="44" cy="-40" rx="17" ry="11" fill="${WHITE}"/>
    ${eyes(e)}
    <ellipse cx="-74" cy="40" rx="16" ry="10" fill="#ff8fa3" opacity="0.35"/>
    <ellipse cx="74" cy="40" rx="16" ry="10" fill="#ff8fa3" opacity="0.35"/>
    ${tongue ? `<path d="M-13 64 Q-15 96 0 98 Q15 96 13 64 Z" fill="#ff6f8a"/><path d="M0 70 L0 90" stroke="#e0506c" stroke-width="2.5" stroke-linecap="round"/>` : ''}
    <path d="M-24 60 Q-12 74 0 61 Q12 74 24 60" stroke="${INK}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <path d="M0 50 L0 61" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M-18 33 Q0 24 18 33 Q16 50 0 53 Q-16 50 -18 33 Z" fill="${INK}"/>
    <ellipse cx="-6" cy="34" rx="6" ry="3" fill="#fff" opacity="0.6"/>
  </g>`;
}

function tail(x, y, wag) {
  return `
  <g transform="translate(${x},${y}) rotate(${wag})">
    <path d="M-10 0 C40 -10 78 -50 62 -112 C56 -128 40 -132 34 -118 C44 -80 20 -50 -18 -32 Z" fill="${GRAY}"/>
    <path d="M62 -112 C56 -128 40 -132 34 -118 C38 -104 38 -96 36 -88 C48 -92 60 -100 62 -112 Z" fill="${WHITE}"/>
  </g>`;
}

function sitting({ wag = -12, eyes: e = 'open', tongue = false, tilt = 0 } = {}) {
  return `
  <ellipse cx="200" cy="386" rx="135" ry="12" fill="#000" opacity="0.28"/>
  ${tail(280, 330, wag)}
  <ellipse cx="128" cy="330" rx="52" ry="46" fill="${GRAY}"/>
  <ellipse cx="272" cy="330" rx="52" ry="46" fill="${GRAY}"/>
  <ellipse cx="200" cy="292" rx="86" ry="86" fill="${GRAY}"/>
  <ellipse cx="200" cy="300" rx="56" ry="78" fill="${WHITE}"/>
  <ellipse cx="108" cy="372" rx="30" ry="15" fill="${WHITE}"/>
  <ellipse cx="292" cy="372" rx="30" ry="15" fill="${WHITE}"/>
  <rect x="156" y="296" width="36" height="78" rx="18" fill="${WHITE}"/>
  <rect x="208" y="296" width="36" height="78" rx="18" fill="${WHITE}"/>
  <ellipse cx="172" cy="372" rx="25" ry="14" fill="${WHITE}"/>
  <ellipse cx="228" cy="372" rx="25" ry="14" fill="${WHITE}"/>
  ${[172, 228].map(x => `<path d="M${x - 7} 366 L${x - 7} 378 M${x + 7} 366 L${x + 7} 378" stroke="#b9bfca" stroke-width="2.5" stroke-linecap="round"/>`).join('')}
  <g transform="translate(200,150) scale(0.95)">${head({ eyes: e, tongue, tilt })}</g>`;
}

function arm(sx, sy, px, py) {
  return `
  <path d="M${sx} ${sy} L${px} ${py}" stroke="${GRAY}" stroke-width="38" stroke-linecap="round"/>
  <path d="M${sx + (px - sx) * 0.3} ${sy + (py - sy) * 0.3} L${px} ${py}" stroke="#f1f3f7" stroke-width="32" stroke-linecap="round"/>
  <circle cx="${px}" cy="${py}" r="21" fill="${WHITE}"/>
  <circle cx="${px}" cy="${py + 4}" r="7" fill="${PINK}"/>`;
}

function standing({ wag = -14, left = [128, 196], right = [244, 252], eyes: e = 'open', tongue = true, tilt = 0 } = {}) {
  const dog = `
  <ellipse cx="200" cy="388" rx="115" ry="11" fill="#000" opacity="0.28"/>
  ${tail(258, 344, wag)}
  <ellipse cx="156" cy="342" rx="42" ry="40" fill="${GRAY}"/>
  <ellipse cx="244" cy="342" rx="42" ry="40" fill="${GRAY}"/>
  <ellipse cx="148" cy="378" rx="32" ry="14" fill="${WHITE}"/>
  <ellipse cx="252" cy="378" rx="32" ry="14" fill="${WHITE}"/>
  <ellipse cx="200" cy="270" rx="74" ry="98" fill="${GRAY}"/>
  <ellipse cx="200" cy="282" rx="50" ry="84" fill="${WHITE}"/>
  ${arm(160, 232, left[0], left[1])}
  ${arm(240, 232, right[0], right[1])}
  <g transform="translate(200,128) scale(0.92)">${head({ eyes: e, tongue, tilt })}</g>`;
  // Köpek sağ alta oturur; sol üst hava durumu yazısına kalır.
  return `<g transform="translate(118,78) scale(0.8)">${dog}</g>`;
}

const frames = {
  sit_1: sitting({ wag: -14 }),
  sit_2: sitting({ wag: 14 }),
  sit_3: sitting({ wag: -14, eyes: 'blink' }),
  sit_4: sitting({ wag: 14, tongue: true, tilt: 7 }),
  stand_1: standing({ wag: -16, left: [118, 172] }),
  stand_2: standing({ wag: 16, left: [100, 150] }),
  stand_3: standing({ wag: 0, left: [118, 172], eyes: 'happy', tilt: -6 }),
  icon: `<g transform="translate(200,215) scale(1.35)">${head({ tongue: true })}</g>`,
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(PREVIEW, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  for (const [name, body] of Object.entries(frames)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 400 400">${defs}${body}</svg>`;
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    const file = name === 'icon' ? path.join(OUT, 'husky_icon.png') : path.join(OUT, `${name}.png`);
    await page.locator('svg').screenshot({ path: file, omitBackground: true });
  }
  // Önizleme: tüm kareler koyu zeminde yan yana
  const html = Object.entries(frames).map(([n, b]) =>
    `<div style="display:inline-block;margin:6px;background:#2b2b2b;border-radius:24px"><svg width="220" height="220" viewBox="0 0 400 400">${defs}${b}</svg><div style="color:#ccc;font:14px sans-serif;text-align:center">${n}</div></div>`).join('');
  await page.setViewportSize({ width: 960, height: 520 });
  await page.setContent(`<html><body style="margin:0;background:#111">${html}</body></html>`);
  await page.screenshot({ path: path.join(PREVIEW, 'frames.png') });
  await browser.close();
  console.log('ok');
})();
