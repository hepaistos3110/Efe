/* Yayamaz arayüz yardımcıları: saat, hava durumu, konuşma balonu, geçmiş çekmecesi. */
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- saat
  const tick = () => { $('clock').textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); };
  tick(); setInterval(tick, 1000);

  // ---------------------------------------------------------------- hava durumu
  const icon = (code, night) => {
    if (code >= 95) return '⛈️';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '🌨️';
    if (code >= 51) return '🌧️';
    if (code >= 45) return '🌫️';
    if (code >= 3) return '☁️';
    if (code >= 1) return night ? '☁️' : '⛅';
    return night ? '🌙' : '☀️';
  };
  function showWeather(w) {
    if (!w || w.hata) return;
    const h = new Date().getHours();
    $('wIcon').textContent = icon(w.simdi?.weather_code ?? 0, h < 6 || h >= 20);
    $('wTemp').textContent = `${Math.round(w.simdi?.temperature_2m)}°`;
    $('wCity').textContent = String(w.yer || '').split(',')[0];
    $('weatherChip').title = `${w.yer}: ${w.durum}`;
  }
  async function loadWeather() {
    if (!settings.city) { $('wTemp').textContent = '—°'; $('wCity').textContent = ''; return; }
    try { showWeather(await fetchWeather(settings.city)); } catch { /* çevrimdışı */ }
  }
  hudEvents.addEventListener('weather', (e) => showWeather(e.detail));
  hudEvents.addEventListener('settings', loadWeather);
  $('weatherChip').addEventListener('click', () => {
    if (!settings.city) { $('settingsBtn').click(); return; }
    getAudioCtx();
    handleUserText(`${settings.city} için hava nasıl?`);
  });
  loadWeather();
  setInterval(loadWeather, 15 * 60 * 1000);

  // ---------------------------------------------------------------- konuşma balonu
  const bubble = $('bubble'), bubbleText = $('bubbleText'), youSaid = $('youSaid');
  let hideBubble = 0, hideYou = 0;
  hudEvents.addEventListener('message', ({ detail: { kind, text } }) => {
    if (kind === 'bot' || kind === 'err') {
      bubbleText.textContent = (kind === 'err' ? '⚠️ ' : '') + text;
      bubble.hidden = false;
      bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
      clearTimeout(hideBubble);
      hideBubble = setTimeout(() => { if (document.body.dataset.state !== 'speaking') bubble.hidden = true; else hideBubble = setTimeout(() => { bubble.hidden = true; }, 6000); }, 5000 + text.length * 60);
    } else if (kind === 'user') {
      youSaid.textContent = text;
      youSaid.hidden = false;
      clearTimeout(hideYou);
      hideYou = setTimeout(() => { youSaid.hidden = true; }, 5000);
    }
  });

  function placeBubble() {
    const hs = window.pandaScene?.headScreen;
    if (hs && !bubble.hidden) {
      const w = bubble.offsetWidth, h = bubble.offsetHeight;
      const W = window.innerWidth, H = window.innerHeight;
      const x = Math.min(W - w / 2 - 12, Math.max(w / 2 + 12, hs.x * W));
      const y = Math.min(H - 220, Math.max(h + 76, hs.y * H));
      bubble.style.left = `${x}px`;
      bubble.style.top = `${y}px`;
    }
    requestAnimationFrame(placeBubble);
  }
  requestAnimationFrame(placeBubble);

  // ---------------------------------------------------------------- geçmiş çekmecesi
  $('historyBtn').addEventListener('click', () => {
    $('drawer').hidden = !$('drawer').hidden;
    $('log').scrollTop = $('log').scrollHeight;
  });
  $('drawerClose').addEventListener('click', () => { $('drawer').hidden = true; });

  // ---------------------------------------------------------------- gökyüzü saat önizlemesi
  const applyPreview = () => {
    if (window.pandaScene) window.pandaScene.setTimeOverride(settings.timePreview || null);
    else setTimeout(applyPreview, 200);
  };
  applyPreview();
})();
