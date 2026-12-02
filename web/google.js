/* Yayamaz Google bağlantısı: Takvim, Gmail, YouTube.
   Google Identity Services ile tarayıcıda giriş yapılır; erişim anahtarı (token) yalnızca bu
   cihazda, bu oturumda tutulur. Gönderme/ekleme işlemleri app.js'teki onay kartından geçer. */
'use strict';
(function () {
  const SCOPES = [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/youtube.readonly',
  ].join(' ');

  let token = null; // { value, exp }
  try {
    const t = JSON.parse(sessionStorage.getItem('yayamaz.gtoken') || 'null');
    if (t && t.exp > Date.now() + 60000) token = t;
  } catch { /* yoksay */ }

  const statusEl = document.getElementById('googleStatus');
  const pill = document.getElementById('gPill');
  function refreshStatus() {
    const ok = connected();
    statusEl.textContent = ok ? 'Bağlı ✓' : settings.googleClientId ? 'Bağlı değil' : 'Önce Client ID girin';
    statusEl.className = 'status-text' + (ok ? ' ok' : '');
    pill.className = 'pill ' + (ok ? 'on' : 'off');
    pill.title = ok ? 'Google bağlı' : 'Google bağlı değil';
  }
  function connected() { return !!token && token.exp > Date.now(); }

  let gisLoading = null;
  function loadGis() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (!gisLoading) {
      gisLoading = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.onload = res;
        s.onerror = () => rej(new Error('Google giriş betiği yüklenemedi'));
        document.head.append(s);
      });
    }
    return gisLoading;
  }

  async function connect() {
    const clientId = (document.getElementById('googleClientId').value || settings.googleClientId).trim();
    if (!clientId) { statusEl.textContent = 'Önce Client ID girin'; return; }
    settings.googleClientId = clientId;
    store.set('googleClientId', clientId);
    statusEl.textContent = 'Bağlanıyor…';
    await loadGis();
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: (resp) => {
        if (resp.error) { statusEl.textContent = 'Bağlanamadı: ' + resp.error; return; }
        token = { value: resp.access_token, exp: Date.now() + (Number(resp.expires_in) || 3600) * 1000 };
        try { sessionStorage.setItem('yayamaz.gtoken', JSON.stringify(token)); } catch { /* yoksay */ }
        refreshStatus();
        addMsg('bot', 'Google hesabına bağlandım! Artık takvimine, e-postalarına ve YouTube\'a bakabilirim. 🐾');
      },
      error_callback: (e) => { statusEl.textContent = 'Bağlanamadı: ' + (e?.type || 'iptal'); },
    });
    client.requestAccessToken({ prompt: connected() ? '' : 'consent' });
  }
  document.getElementById('googleConnect').addEventListener('click', () => connect().catch((e) => { statusEl.textContent = e.message; }));

  async function gfetch(url, opts = {}) {
    if (!connected()) throw new Error('Google bağlı değil. Ayarlar > Google ile bağlan düğmesine basılmalı (oturum her saat yenilenir).');
    const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token.value}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (r.status === 401) { token = null; refreshStatus(); throw new Error('Google oturumunun süresi doldu; Ayarlar\'dan tekrar bağlanılmalı.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error?.message || `Google hatası (HTTP ${r.status})`);
    return d;
  }

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pad = (n) => String(n).padStart(2, '0');
  const fmtLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  // "2026-12-03T15:00", "2026-12-03 15:00" veya "2026-12-03" → yerel ISO (saat dilimi ayrıca gönderilir)
  function localIso(v) {
    let x = String(v || '').trim().replace(' ', 'T').replace(/(Z|[+-]\d\d:?\d\d)$/, '');
    if (/^\d{4}-\d\d-\d\d$/.test(x)) x += 'T09:00';
    const d = new Date(x);
    if (Number.isNaN(d.getTime())) throw new Error('Tarih anlaşılamadı: ' + v);
    return fmtLocal(d);
  }

  // UTF-8 metni base64'e çevir
  const b64 = (str) => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  };

  window.googleTools = {
    connected,

    async takvim_oku({ baslangic, gun_sayisi } = {}) {
      const start = baslangic ? new Date(`${String(baslangic).slice(0, 10)}T00:00:00`) : new Date(new Date().setHours(0, 0, 0, 0));
      const end = new Date(start.getTime() + Math.max(1, Math.min(31, Number(gun_sayisi) || 1)) * 86400000);
      const q = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '15', timeZone: tz });
      const d = await gfetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`);
      return {
        aralik: `${start.toLocaleDateString('tr-TR')} - ${new Date(end - 1).toLocaleDateString('tr-TR')}`,
        etkinlikler: (d.items || []).map((e) => ({
          baslik: e.summary || '(başlıksız)',
          baslangic: e.start?.dateTime || e.start?.date,
          bitis: e.end?.dateTime || e.end?.date,
          yer: e.location,
        })),
      };
    },

    async takvim_ekle({ baslik, baslangic, bitis, aciklama }) {
      const s = localIso(baslangic);
      const e = bitis ? localIso(bitis) : fmtLocal(new Date(new Date(s).getTime() + 3600000));
      const d = await gfetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        body: JSON.stringify({ summary: baslik, description: aciklama, start: { dateTime: s, timeZone: tz }, end: { dateTime: e, timeZone: tz } }),
      });
      return { tamam: true, eklendi: d.summary, baslangic: d.start?.dateTime };
    },

    async gmail_oku({ adet, sorgu } = {}) {
      const n = Math.max(1, Math.min(10, Number(adet) || 5));
      const q = new URLSearchParams({ maxResults: String(n), q: sorgu || 'in:inbox is:unread newer_than:2d' });
      const list = await gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${q}`);
      const msgs = await Promise.all((list.messages || []).map((m) =>
        gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`)));
      return {
        sayi: msgs.length,
        epostalar: msgs.map((m) => {
          const h = Object.fromEntries((m.payload?.headers || []).map((x) => [x.name, x.value]));
          return { gonderen: h.From, konu: h.Subject, tarih: h.Date, ozet: m.snippet };
        }),
      };
    },

    async gmail_gonder({ kime, konu, metin }) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(kime || '')) throw new Error('Geçersiz e-posta adresi');
      const raw = [
        `To: ${kime}`,
        `Subject: =?UTF-8?B?${b64(konu || '')}?=`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        b64(metin || ''),
      ].join('\r\n');
      const d = await gfetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        body: JSON.stringify({ raw: b64(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }),
      });
      return { tamam: true, gonderildi: true, id: d.id };
    },

    async youtube_oynat({ sorgu }) {
      if (connected()) {
        try {
          const q = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '1', q: sorgu, regionCode: 'TR' });
          const d = await gfetch(`https://www.googleapis.com/youtube/v3/search?${q}`);
          const v = d.items?.[0];
          if (v) {
            await openUrl(`https://www.youtube.com/watch?v=${v.id.videoId}`);
            return { tamam: true, acilan: v.snippet.title, kanal: v.snippet.channelTitle };
          }
        } catch (err) { console.warn('YouTube araması:', err); }
      }
      await openUrl('https://www.youtube.com/results?search_query=' + encodeURIComponent(sorgu));
      return { tamam: true, acilan: 'YouTube arama sonuçları', not: 'Google bağlı olmadığı için arama sayfası açıldı' };
    },
  };

  refreshStatus();
  setInterval(refreshStatus, 30000);
})();
