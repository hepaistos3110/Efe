/* Yayamaz HUD: açılış, saat, sistem göstergeleri ve ses dalgası. app.js'ten sonra yüklenir. */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Reaktör dış halkasındaki çentikler ---
  const ticks = $('ticks');
  const NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const major = i % 10 === 0;
    const r1 = 188, r2 = major ? 200 : 194;
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', 200 + r1 * Math.cos(a)); l.setAttribute('y1', 200 + r1 * Math.sin(a));
    l.setAttribute('x2', 200 + r2 * Math.cos(a)); l.setAttribute('y2', 200 + r2 * Math.sin(a));
    if (major) l.setAttribute('class', 'major');
    ticks.append(l);
  }

  // --- Açılış animasyonu ---
  const boot = $('boot');
  const lines = [
    'Çekirdek sistemler başlatılıyor',
    'Ses tanıma modülü yükleniyor',
    'Yapay zekâ bağlantısı kuruluyor',
    'Ses sentezleyici hazırlanıyor',
    'Arayüz kalibre ediliyor',
  ];
  let seenBoot = false;
  try { seenBoot = sessionStorage.getItem('yayamaz.boot') === '1'; } catch { /* yoksay */ }
  if (reduceMotion || seenBoot) {
    boot.classList.add('done');
  } else {
    const box = $('bootLines'), bar = $('bootBar');
    lines.forEach((t, i) => setTimeout(() => {
      const d = document.createElement('div'); d.textContent = t; box.append(d);
      setTimeout(() => d.classList.add('ok'), 180);
      bar.style.width = `${((i + 1) / lines.length) * 100}%`;
    }, 120 + i * 260));
    setTimeout(() => boot.classList.add('done'), 120 + lines.length * 260 + 450);
    boot.addEventListener('click', () => boot.classList.add('done'));
    try { sessionStorage.setItem('yayamaz.boot', '1'); } catch { /* yoksay */ }
  }

  // --- Saat ve tarih ---
  function tick() {
    const d = new Date();
    const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    $('clockBig').textContent = hm;
    $('clockMini').textContent = hm;
    $('dateText').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('secBar').style.width = `${(d.getSeconds() / 59) * 100}%`;
  }
  tick(); setInterval(tick, 1000);

  // --- Sistem göstergeleri ---
  const setRead = (id, text, cls) => { const el = $(id); el.textContent = text; el.className = cls || ''; };
  function refreshReadouts() {
    try {
      // pc ve settings, app.js'in genel (global) değişkenleri
      setRead('sysPc', pc ? `BAĞLI · ${String(pc.platform).toUpperCase()}` : 'BAĞLI DEĞİL', pc ? 'ok' : 'warn');
      setRead('sysModel', (settings.model || '').replace(/^gemini-/, '').toUpperCase());
      setRead('sysVoice', settings.ttsEngine === 'cihaz' ? 'CİHAZ' : `GEMINI · ${String(settings.ttsVoice).toUpperCase()}`);
      setRead('sysListen', $('wakeToggle').checked ? 'SÜREKLİ' : 'DOKUNARAK', $('wakeToggle').checked ? 'ok' : '');
      setRead('sysState', settings.apiKey ? 'ÇEVRİMİÇİ' : 'ANAHTAR YOK', settings.apiKey ? 'ok' : 'warn');
    } catch { /* app.js henüz hazır değil */ }
    const online = navigator.onLine;
    setRead('sysNet', online ? 'ÇEVRİMİÇİ' : 'BAĞLANTI YOK', online ? 'ok' : 'warn');
  }
  refreshReadouts(); setInterval(refreshReadouts, 1500);
  window.addEventListener('online', refreshReadouts);
  window.addEventListener('offline', refreshReadouts);
  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      const upd = () => setRead('sysBat', `%${Math.round(b.level * 100)}${b.charging ? ' · ŞARJ' : ''}`, b.level < 0.2 && !b.charging ? 'warn' : 'ok');
      upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd);
    }).catch(() => {});
  }

  // --- Ses dalgası halkası (canvas) ---
  const canvas = $('wave');
  const ctx = canvas.getContext('2d');
  const BARS = 96;
  const levels = new Float32Array(BARS);
  let freq = null;
  let t = 0;

  function accentColor() {
    return getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#3fd0ff';
  }

  function draw() {
    const state = document.body.dataset.state;
    const W = canvas.width, C = W / 2, scale = W / 400;
    ctx.clearRect(0, 0, W, W);
    t += 1;

    let real = false;
    if (state === 'speaking' && typeof audioAnalyser !== 'undefined' && audioAnalyser && typeof currentTts !== 'undefined' && currentTts) {
      if (!freq) freq = new Uint8Array(audioAnalyser.frequencyBinCount);
      audioAnalyser.getByteFrequencyData(freq);
      real = true;
    }

    for (let i = 0; i < BARS; i++) {
      let target;
      if (real) {
        // simetrik: halkanın iki yarısı aynı frekansları gösterir
        const k = i < BARS / 2 ? i : BARS - 1 - i;
        target = freq[Math.min(freq.length - 1, 2 + Math.floor(k * 0.9))] / 255;
      } else if (state === 'speaking') {
        target = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.12 + i * 0.5)) * Math.random();
      } else if (state === 'listening') {
        target = 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(t * 0.08 + i * 0.35));
      } else if (state === 'thinking') {
        const head = (t * 1.6) % BARS;
        const dist = Math.min(Math.abs(i - head), BARS - Math.abs(i - head));
        target = Math.max(0.04, 0.6 - dist * 0.05);
      } else {
        target = 0.05 + 0.03 * Math.sin(t * 0.03 + i * 0.2);
      }
      levels[i] += (target - levels[i]) * 0.25;
    }

    const color = accentColor();
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8 * scale;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4 * scale;
    const r0 = 72 * scale, span = 40 * scale;
    for (let i = 0; i < BARS; i++) {
      const a = (i / BARS) * Math.PI * 2 - Math.PI / 2;
      const len = 2 * scale + levels[i] * span;
      ctx.globalAlpha = 0.35 + levels[i] * 0.65;
      ctx.beginPath();
      ctx.moveTo(C + r0 * Math.cos(a), C + r0 * Math.sin(a));
      ctx.lineTo(C + (r0 + len) * Math.cos(a), C + (r0 + len) * Math.sin(a));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Konuşurken merkez disk sesle büyüsün
    if (real) {
      let sum = 0; for (let i = 0; i < 24; i++) sum += freq[i];
      document.querySelector('.core-disc').style.transform = `scale(${1 + (sum / (24 * 255)) * 0.35})`;
    } else {
      document.querySelector('.core-disc').style.transform = '';
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
