/* Yayamaz HUD: açılış, saat, canlı paneller, ses dalgaları, radar ve şehir silüeti.
   app.js'ten sonra yüklenir; onun genel değişkenlerini (settings, pc, store, hudEvents,
   audioAnalyser, currentTts, activeTimers, lastWeather, fetchWeather, handleUserText) kullanır. */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const accent = () => getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#3fd0ff';

  // ---------------------------------------------------------------- Şehir silüeti
  (function drawCity() {
    const svg = $('city');
    svg.setAttribute('viewBox', '0 0 1600 500');
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let html = '';
    for (const [layer, cls, minH, maxH] of [[0, 'b2', 120, 300], [1, 'b', 60, 420]]) {
      let x = -20;
      while (x < 1620) {
        const w = 30 + rnd() * 70;
        // ortada reaktörün arkası daha alçak olsun
        const mid = 1 - Math.max(0, 1 - Math.abs(x - 800) / 420) * 0.55;
        const h = (minH + rnd() * (maxH - minH)) * mid;
        html += `<rect class="${cls}" x="${x.toFixed(0)}" y="${(500 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"/>`;
        if (layer === 1) {
          for (let wy = 500 - h + 8; wy < 490; wy += 9) {
            for (let wx = x + 5; wx < x + w - 5; wx += 8) {
              if (rnd() < 0.09) html += `<rect class="${rnd() < 0.3 ? 'wy' : 'w'}" x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="2.5" height="3" opacity="${(0.3 + rnd() * 0.6).toFixed(2)}"/>`;
            }
          }
        }
        x += w + 2 + rnd() * 6;
      }
    }
    svg.innerHTML = html;
  })();

  // ---------------------------------------------------------------- Reaktör çentikleri
  const ticks = $('ticks');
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

  // ---------------------------------------------------------------- Açılış
  const boot = $('boot');
  let seenBoot = false;
  try { seenBoot = sessionStorage.getItem('yayamaz.boot') === '1'; } catch { /* yoksay */ }
  if (reduceMotion || seenBoot) {
    boot.classList.add('done');
  } else {
    const lines = ['Çekirdek sistemler başlatılıyor', 'Ses tanıma modülü yükleniyor', 'Yapay zekâ bağlantısı kuruluyor', 'Ses sentezleyici hazırlanıyor', 'Arayüz kalibre ediliyor'];
    lines.forEach((t, i) => setTimeout(() => {
      const d = document.createElement('div'); d.textContent = t; $('bootLines').append(d);
      setTimeout(() => d.classList.add('ok'), 180);
      $('bootBar').style.width = `${((i + 1) / lines.length) * 100}%`;
    }, 120 + i * 260));
    setTimeout(() => boot.classList.add('done'), 120 + lines.length * 260 + 450);
    boot.addEventListener('click', () => boot.classList.add('done'));
    try { sessionStorage.setItem('yayamaz.boot', '1'); } catch { /* yoksay */ }
  }

  // ---------------------------------------------------------------- Saat
  function tickClock() {
    const d = new Date();
    $('clockBig').textContent = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    $('dateText').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  tickClock(); setInterval(tickClock, 1000);

  // ---------------------------------------------------------------- Sistem durumu
  const setBar = (key, pct, label) => {
    const bar = $('bar' + key), val = $('val' + key);
    if (pct == null || Number.isNaN(pct)) { bar.style.width = '0'; val.textContent = label || '—'; return; }
    bar.style.width = `${Math.max(2, Math.min(100, pct))}%`;
    bar.classList.toggle('warn', key === 'Bat' ? pct < 20 : pct > 85);
    val.textContent = label || `%${Math.round(pct)}`;
  };

  let battery = null;
  if (navigator.getBattery) navigator.getBattery().then((b) => { battery = b; refreshSystem(); }).catch(() => {});

  async function refreshSystem() {
    let live = null;
    if (pc) {
      try {
        const r = await fetch(pc.url + '/api/canli', { headers: { 'X-George': '1' } });
        if (r.ok) live = await r.json();
      } catch { /* modül kapanmış olabilir */ }
    }
    setBar('Cpu', live?.cpu);
    setBar('Ram', live?.bellek);
    setBar('Disk', live?.disk);
    const batPct = live?.pil ?? (battery ? battery.level * 100 : null);
    const charging = live?.sarjda ?? battery?.charging;
    setBar('Bat', batPct, batPct == null ? '—' : `%${Math.round(batPct)}${charging ? '⚡' : ''}`);

    const online = navigator.onLine;
    const conn = navigator.connection;
    const mbps = conn?.downlink;
    if (!online) setBar('Net', 0, 'YOK');
    else if (mbps) setBar('Net', Math.min(100, (mbps / 20) * 100), `${mbps >= 10 ? Math.round(mbps) : mbps.toFixed(1)}M`);
    else setBar('Net', 100, 'VAR');
    $('netPill').className = 'pill ' + (online ? 'on' : 'off-net');

    $('sysHint').textContent = live ? '' : 'İşlemci, bellek ve depolama bilgisi için Yayamaz\'ı bilgisayarda açın.';

    const ok = online && !!settings.apiKey;
    $('opsText').textContent = !settings.apiKey ? 'API ANAHTARI GEREKLİ' : online ? 'TÜM SİSTEMLER ÇALIŞIYOR' : 'İNTERNET BAĞLANTISI YOK';
    $('opsText').parentElement.classList.toggle('warn', !ok);
  }
  refreshSystem(); setInterval(refreshSystem, 2500);
  window.addEventListener('online', refreshSystem);
  window.addEventListener('offline', refreshSystem);

  // ---------------------------------------------------------------- Ortam (hava durumu) + konum
  let coords = null;
  function showWeather(w) {
    if (!w) return;
    if (w.hata) { $('envCond').textContent = w.hata; return; }
    const c = w.simdi || {}, d = w.bugun || {};
    const code = c.weather_code ?? 0;
    const ICONS = {
      sun: '<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
      cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18Z"/>',
      rain: '<path d="M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
      snow: '<path d="M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"/><path d="M8 19h.01M12 20h.01M16 19h.01M10 22h.01M14 22h.01"/>',
      storm: '<path d="M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"/><path d="M12 15l-2 4h4l-2 4"/>',
    };
    const kind = code >= 95 ? 'storm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : code >= 51 ? 'rain' : code >= 2 ? 'cloud' : 'sun';
    document.querySelector('.env-icon').innerHTML = ICONS[kind];
    $('envTemp').textContent = `${Math.round(c.temperature_2m)}°`;
    $('envCond').textContent = w.durum;
    $('envFeels').textContent = c.apparent_temperature != null ? `${Math.round(c.apparent_temperature)}°` : '—';
    $('envHum').textContent = c.relative_humidity_2m != null ? `%${c.relative_humidity_2m}` : '—';
    $('envWind').textContent = c.wind_speed_10m != null ? `${Math.round(c.wind_speed_10m)} km/s` : '—';
    $('envRain').textContent = d.precipitation_probability_max?.[0] != null ? `%${d.precipitation_probability_max[0]}` : '—';
    $('envBtn').textContent = 'Yenile';
    $('locCity').textContent = w.yer;
    const k = w.koordinat;
    if (k) {
      $('locCoord').textContent = `${Math.abs(k.enlem).toFixed(3)}° ${k.enlem >= 0 ? 'K' : 'G'}\n${Math.abs(k.boylam).toFixed(3)}° ${k.boylam >= 0 ? 'D' : 'B'}`;
      $('locCoord').style.whiteSpace = 'pre-line';
      coords = k;
    }
  }

  async function loadWeather(askLocation) {
    try {
      if (settings.city) return showWeather(await fetchWeather(settings.city));
      if (askLocation && navigator.geolocation) {
        $('envCond').textContent = 'Konum alınıyor…';
        navigator.geolocation.getCurrentPosition(
          async (pos) => showWeather(await fetchWeather(null, pos.coords)),
          () => { $('envCond').textContent = 'Konum izni yok'; },
          { timeout: 10000, maximumAge: 600000 },
        );
      }
    } catch { $('envCond').textContent = 'Hava durumu alınamadı'; }
  }
  hudEvents.addEventListener('weather', (e) => showWeather(e.detail));
  hudEvents.addEventListener('settings', () => loadWeather(false));
  $('envBtn').addEventListener('click', () => {
    if (!settings.city && !navigator.geolocation) { $('settingsBtn').click(); return; }
    loadWeather(true);
  });
  if (lastWeather) showWeather(lastWeather); else loadWeather(false);
  setInterval(() => loadWeather(false), 15 * 60 * 1000);

  // ---------------------------------------------------------------- Görevler
  function renderTasks() {
    const ul = $('taskList');
    ul.innerHTML = '';
    const now = Date.now();
    for (const t of activeTimers) {
      const li = document.createElement('li'); li.className = 'timer';
      const left = Math.max(0, Math.round((t.bitis - now) / 1000));
      const span = document.createElement('span'); span.textContent = t.mesaj;
      const small = document.createElement('small');
      small.textContent = left >= 60 ? `${Math.floor(left / 60)} dk ${left % 60} sn` : `${left} sn`;
      li.append(span, small); ul.append(li);
    }
    const notes = store.get('notes', []);
    for (const n of notes.slice(-8).reverse()) {
      const li = document.createElement('li');
      const span = document.createElement('span'); span.textContent = n.metin;
      const small = document.createElement('small'); small.textContent = String(n.zaman || '').split(' ')[0] || '';
      li.append(span, small); ul.append(li);
    }
    if (!ul.children.length) {
      const li = document.createElement('li'); li.className = 'empty';
      li.textContent = 'Görev yok. "Not al: …" ya da "5 dakika sonra hatırlat" diyebilirsiniz.';
      ul.append(li);
    }
  }
  hudEvents.addEventListener('tasks', renderTasks);
  renderTasks();
  setInterval(() => { if (activeTimers.length) renderTasks(); }, 1000);

  // ---------------------------------------------------------------- Durum yazıları
  hudEvents.addEventListener('message', (e) => {
    if (e.detail.kind === 'user') $('lastHeard').textContent = `› ${e.detail.text}`;
  });
  const voiceStatus = { idle: 'SESLİ KOMUT HAZIR', listening: 'DİNLİYOR', thinking: 'İŞLENİYOR', speaking: 'KONUŞUYOR', error: 'HATA' };
  new MutationObserver(() => {
    $('voiceStatus').textContent = voiceStatus[document.body.dataset.state] || 'SESLİ KOMUT HAZIR';
  }).observe(document.body, { attributes: true, attributeFilter: ['data-state'] });

  // ---------------------------------------------------------------- Alt menü
  const ask = (q) => { try { getAudioCtx(); } catch { /* yoksay */ } handleUserText(q); };
  $('dockTalk').addEventListener('click', () => $('core').click());
  $('dockWeather').addEventListener('click', () => ask(settings.city ? `${settings.city} için hava nasıl?` : 'Hava durumunu söyler misin? Hangi şehirde olduğumu bilmiyorsan sor.'));
  $('dockTasks').addEventListener('click', () => ask('Notlarımı ve kurulu zamanlayıcıları oku.'));
  $('dockSystem').addEventListener('click', () => ask(pc ? 'Bilgisayarın sistem durumunu kısaca özetle.' : 'Sistemlerin durumu nasıl? Kısaca söyle.'));
  $('dockSettings').addEventListener('click', () => $('settingsBtn').click());

  // ---------------------------------------------------------------- Animasyonlar (tek döngü)
  const wave = $('wave'), wctx = wave.getContext('2d');
  const strip = $('voiceWave'), sctx = strip.getContext('2d');
  const radar = $('radar'), rctx = radar.getContext('2d');
  const BARS = 96;
  const levels = new Float32Array(BARS);
  let freq = null, timeData = null, t = 0;
  const blips = Array.from({ length: 5 }, (_, i) => ({ a: (i * 1.3) % (Math.PI * 2), r: 0.25 + ((i * 37) % 60) / 100, life: 0 }));

  function readAudio() {
    const state = document.body.dataset.state;
    if (state === 'speaking' && audioAnalyser && currentTts) {
      if (!freq) { freq = new Uint8Array(audioAnalyser.frequencyBinCount); timeData = new Uint8Array(audioAnalyser.fftSize); }
      audioAnalyser.getByteFrequencyData(freq);
      audioAnalyser.getByteTimeDomainData(timeData);
      return true;
    }
    return false;
  }

  function drawRing(real, state, color) {
    const W = wave.width, C = W / 2, scale = W / 480; // viewBox 480 birim
    wctx.clearRect(0, 0, W, W);
    for (let i = 0; i < BARS; i++) {
      let target;
      if (real) {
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
    wctx.strokeStyle = color; wctx.shadowColor = color; wctx.shadowBlur = 8 * scale;
    wctx.lineCap = 'round'; wctx.lineWidth = 2.4 * scale;
    const r0 = 72 * scale, span = 40 * scale;
    for (let i = 0; i < BARS; i++) {
      const a = (i / BARS) * Math.PI * 2 - Math.PI / 2;
      const len = 2 * scale + levels[i] * span;
      wctx.globalAlpha = 0.35 + levels[i] * 0.65;
      wctx.beginPath();
      wctx.moveTo(C + r0 * Math.cos(a), C + r0 * Math.sin(a));
      wctx.lineTo(C + (r0 + len) * Math.cos(a), C + (r0 + len) * Math.sin(a));
      wctx.stroke();
    }
    wctx.globalAlpha = 1;
    const disc = document.querySelector('.core-disc');
    if (real) {
      let sum = 0; for (let i = 0; i < 24; i++) sum += freq[i];
      disc.style.transform = `scale(${1 + (sum / (24 * 255)) * 0.35})`;
    } else disc.style.transform = '';
  }

  function drawStrip(real, state, color) {
    const W = strip.width, H = strip.height, mid = H / 2;
    sctx.clearRect(0, 0, W, H);
    sctx.strokeStyle = color; sctx.shadowColor = color; sctx.shadowBlur = 6; sctx.lineWidth = 2;
    sctx.beginPath();
    const N = 120;
    const amp = state === 'speaking' ? 0.8 : state === 'listening' ? 0.45 : state === 'thinking' ? 0.2 : 0.06;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * W;
      let y;
      if (real) {
        y = ((timeData[Math.floor((i / N) * (timeData.length - 1))] - 128) / 128) * H * 1.6;
      } else {
        const env = Math.sin((i / N) * Math.PI);
        y = env * amp * H * 0.42 * (Math.sin(i * 0.35 + t * 0.15) * 0.6 + Math.sin(i * 0.9 - t * 0.27) * 0.4);
      }
      i ? sctx.lineTo(x, mid + y) : sctx.moveTo(x, mid + y);
    }
    sctx.stroke();
    sctx.globalAlpha = 0.25; sctx.beginPath(); sctx.moveTo(0, mid); sctx.lineTo(W, mid); sctx.stroke(); sctx.globalAlpha = 1;
  }

  function drawRadar(color) {
    const W = radar.width, C = W / 2, R = C - 6;
    rctx.clearRect(0, 0, W, W);
    rctx.strokeStyle = color; rctx.fillStyle = color; rctx.lineWidth = 1.5;
    rctx.globalAlpha = 0.35;
    for (const f of [1, 0.66, 0.33]) { rctx.beginPath(); rctx.arc(C, C, R * f, 0, Math.PI * 2); rctx.stroke(); }
    rctx.beginPath(); rctx.moveTo(C - R, C); rctx.lineTo(C + R, C); rctx.moveTo(C, C - R); rctx.lineTo(C, C + R); rctx.stroke();
    // tarama
    const ang = (t * 0.03) % (Math.PI * 2);
    const g = rctx.createConicGradient ? rctx.createConicGradient(ang - 0.9, C, C) : null;
    if (g) {
      g.addColorStop(0, 'transparent'); g.addColorStop(0.14, color); g.addColorStop(0.1401, 'transparent');
      rctx.globalAlpha = 0.35; rctx.fillStyle = g;
      rctx.beginPath(); rctx.moveTo(C, C); rctx.arc(C, C, R, 0, Math.PI * 2); rctx.fill();
      rctx.fillStyle = color;
    }
    // konum noktası (merkez) ve tarama geçince parlayan işaretler
    for (const b of blips) {
      const diff = ((ang - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (diff < 0.05) b.life = 1;
      b.life *= 0.985;
      rctx.globalAlpha = b.life * 0.9;
      rctx.beginPath(); rctx.arc(C + Math.cos(b.a) * R * b.r, C + Math.sin(b.a) * R * b.r, 4, 0, Math.PI * 2); rctx.fill();
    }
    rctx.globalAlpha = coords ? 1 : 0.4;
    rctx.beginPath(); rctx.arc(C, C, 6 + Math.sin(t * 0.1) * 1.5, 0, Math.PI * 2); rctx.fill();
    rctx.globalAlpha = 1;
  }

  function frame() {
    t += 1;
    const state = document.body.dataset.state;
    const color = accent();
    const real = readAudio();
    drawRing(real, state, color);
    drawStrip(real, state, color);
    if (t % 2 === 0) drawRadar(color);
    requestAnimationFrame(frame);
  }
  if (reduceMotion) { t = 50; drawRing(false, 'idle', accent()); drawStrip(false, 'idle', accent()); drawRadar(accent()); }
  else requestAnimationFrame(frame);
})();
