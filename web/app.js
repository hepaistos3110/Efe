/* Yayamaz: ormanda yaşayan, Türkçe konuşan kızıl panda asistan (Gemini + Web Speech API) */
'use strict';

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'; // hızlı: sesli sohbet için ideal
const FALLBACK_MODEL = 'gemini-3.5-flash';
const REQUEST_TIMEOUT_MS = 20000;
const WAKE_RE = /^\s*(hey\s+|hay\s+)?(yaya\s?maz|yayamas|yayamazs?|yaya\s?mas|ya\s?yamaz)[\s,.!?]*/i;

const store = {
  get(k, d) { try { const v = localStorage.getItem('george.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('george.' + k, JSON.stringify(v)); } catch { /* yoksay */ } },
};

const settings = {
  apiKey: store.get('apiKey', ''),
  model: store.get('model', DEFAULT_MODEL),
  voice: store.get('voice', ''),
  rate: store.get('rate', 1.05),
  pcUrl: store.get('pcUrl', ''),
  ttsEngine: store.get('ttsEngine', 'gemini'), // 'gemini' (doğal) veya 'cihaz'
  ttsVoice: store.get('ttsVoice', 'Zephyr'),
  voiceStyle: store.get('voiceStyle', 'cocuk'), // 'cocuk' (çocuksu) veya 'yetiskin'
  ttsModel: store.get('ttsModel', 'gemini-3.8-flash-lite-tts'),
  city: store.get('city', ''),
  googleClientId: store.get('googleClientId', ''),
  contacts: store.get('contacts', ''),
  timePreview: store.get('timePreview', ''),
};

// Eski kurulumlarda kayıtlı yetişkin ses (Charon/Puck) bir kereliğine Zephyr çocuksu sesine geçsin
if (!store.get('voiceV3', false)) {
  if (['Charon', 'Puck'].includes(settings.ttsVoice)) { settings.ttsVoice = 'Zephyr'; store.set('ttsVoice', 'Zephyr'); }
  store.set('voiceV3', true);
}

// Arayüz panelleri (hud.js) için olaylar
const hudEvents = new EventTarget();
let lastWeather = null;
const activeTimers = []; // { bitis: Date, mesaj }

// ---------------------------------------------------------------------------
// Arayüz
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const ui = {
  core: $('core'), stateText: $('stateText'), liveText: $('liveText'), log: $('log'),
  pcPill: $('pcPill'), wake: $('wakeToggle'), textForm: $('textForm'), textInput: $('textInput'),
  dialog: $('settings'),
};

const STATE_LABELS = {
  idle: 'Konuşmak için dokun',
  listening: 'Dinliyor…',
  wake: '"Yayamaz" demeni bekliyor',
  thinking: 'Düşünüyor…',
  speaking: 'Konuşuyor (susturmak için dokun)',
  error: 'Bir sorun oldu',
};

function setState(s) {
  ui.core.className = 'mic ' + (s === 'wake' ? 'idle' : s);
  document.body.dataset.state = s === 'wake' ? 'idle' : s;
  window.pandaScene?.setState(s);
  ui.stateText.textContent = STATE_LABELS[s] || s;
}

function addMsg(kind, text, link) {
  const el = document.createElement('div');
  el.className = 'msg ' + kind;
  el.textContent = text;
  if (link) {
    el.append(' ');
    const a = document.createElement('a');
    a.href = link; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Açmak için dokun';
    el.append(a);
  }
  ui.log.append(el);
  ui.log.scrollTop = ui.log.scrollHeight;
  if (typeof hudEvents !== 'undefined') hudEvents.dispatchEvent(new CustomEvent('message', { detail: { kind, text } }));
  return el;
}

// ---------------------------------------------------------------------------
// Konuşma (TTS)
// ---------------------------------------------------------------------------
const synth = window.speechSynthesis;
let voices = [];

function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
  const sel = $('voice');
  sel.innerHTML = '';
  const sorted = [...voices].sort((a, b) => (b.lang.startsWith('tr') - a.lang.startsWith('tr')));
  for (const v of sorted) {
    const o = document.createElement('option');
    o.value = v.name; o.textContent = `${v.name} (${v.lang})`;
    sel.append(o);
  }
  sel.value = pickVoice()?.name || '';
}
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

function pickVoice() {
  return voices.find((v) => v.name === settings.voice)
    || voices.find((v) => v.lang === 'tr-TR')
    || voices.find((v) => v.lang.toLowerCase().startsWith('tr'));
}

function cleanForSpeech(text) {
  return text.replace(/[*_#`>]/g, '').replace(/https?:\/\/\S+/g, 'bağlantı').trim();
}

// --- Gemini doğal sesi (parça parça gelir, gelir gelmez çalınır) ---
const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_FALLBACK_MODELS = ['gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview'];
let ttsWorkingModel = null; // bu oturumda çalıştığı görülen model
const GEMINI_VOICES = [
  ['Zephyr', 'Parlak, neşeli (Yayamaz\'ın sesi)'],
  ['Puck', 'Neşeli, enerjik (çocuksu)'],
  ['Leda', 'Genç, canlı'],
  ['Charon', 'Erkek: sakin, bilgili (JARVIS tarzı)'],
  ['Orus', 'Erkek: kararlı, olgun'],
  ['Iapetus', 'Erkek: net, açık'],
  ['Algieba', 'Erkek: yumuşak, akıcı'],
  ['Fenrir', 'Erkek: heyecanlı'],
  ['Enceladus', 'Erkek: alçak, nefesli'],
  ['Kore', 'Kadın: kararlı, güven veren'],
  ['Sulafat', 'Kadın: sıcak, samimi'],
  ['Aoede', 'Kadın: ferah, rahat'],
  ['Despina', 'Kadın: yumuşak, akıcı'],
];
const TTS_STYLES = {
  cocuk: 'Küçük, sevimli, 7 yaşında bir çocuk gibi konuş: ince ve tiz, neşeli, meraklı ve canlı bir sesle; gerçek bir insan çocuğu gibi doğal, akıcı ve biraz hızlı, Türkçe söyle:',
  yetiskin: 'Gerçek bir insan gibi; doğal, sıcak, akıcı ve samimi bir tonla, Türkçe söyle:',
};
const isChildVoice = () => settings.voiceStyle !== 'yetiskin';
// Çocuksu seste sesi çalarken hafifçe inceltir (yaklaşık 1 yarım ton)
const childRate = () => (isChildVoice() ? 1.07 : 1);

let audioCtx = null;
let audioAnalyser = null; // arayüzdeki ses dalgası bunu okur (hud.js)
let currentTts = null; // { ctrl, sources }

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioAnalyser = audioCtx.createAnalyser();
    audioAnalyser.fftSize = 256;
    audioAnalyser.smoothingTimeConstant = 0.75;
    audioAnalyser.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function pcmToBuffer(ctx, bytes, rate) {
  const n = bytes.length >> 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
  const buf = ctx.createBuffer(1, n, rate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = view.getInt16(i * 2, true) / 32768;
  return buf;
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function speakGemini(text) {
  const ctx = getAudioCtx();
  const ctrl = new AbortController();
  const tts = { ctrl, sources: [] };
  currentTts = tts;
  const body = {
    contents: [{ parts: [{ text: `${TTS_STYLES[isChildVoice() ? 'cocuk' : 'yetiskin']} ${text}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: settings.ttsVoice || 'Zephyr' } } },
    },
  };
  const timer = setTimeout(() => ctrl.abort(), 30000);
  // Bir ses modelinin günlük kotası dolarsa (429) ya da model yoksa (404) sıradakini dene
  const models = [...new Set([ttsWorkingModel, settings.ttsModel || DEFAULT_TTS_MODEL, ...TTS_FALLBACK_MODELS].filter(Boolean))];
  let r = null;
  for (const m of models) {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (r.ok) { ttsWorkingModel = m; break; }
    if (r.status !== 429 && r.status !== 404 && r.status !== 503) break;
    console.warn(`Ses modeli ${m} kullanılamadı (HTTP ${r.status}), sıradaki deneniyor`);
  }
  if (!r.ok) { clearTimeout(timer); throw new Error(r.status === 429 ? 'Ses kotası doldu' : `Ses servisi: HTTP ${r.status}`); }

  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let sse = '';
  let leftover = null; // tek sayıda bayt gelirse bir sonraki parçaya taşı
  let nextTime = 0;
  let lastSource = null;

  const schedule = (bytes, rate) => {
    if (leftover) { const m = new Uint8Array(leftover.length + bytes.length); m.set(leftover); m.set(bytes, leftover.length); bytes = m; leftover = null; }
    if (bytes.length % 2) { leftover = bytes.slice(-1); bytes = bytes.slice(0, -1); }
    if (!bytes.length) return;
    const src = ctx.createBufferSource();
    src.buffer = pcmToBuffer(ctx, bytes, rate);
    src.playbackRate.value = childRate();
    src.connect(audioAnalyser);
    if (nextTime < ctx.currentTime + 0.05) nextTime = ctx.currentTime + 0.12; // küçük tampon: takılmadan başlasın
    src.start(nextTime);
    nextTime += src.buffer.duration / src.playbackRate.value;
    tts.sources.push(src);
    lastSource = src;
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      sse += dec.decode(value, { stream: true });
      let i;
      while ((i = sse.indexOf('\n')) >= 0) {
        const line = sse.slice(0, i).trim();
        sse = sse.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        let d;
        try { d = JSON.parse(line.slice(5)); } catch { continue; }
        for (const part of d.candidates?.[0]?.content?.parts || []) {
          const inline = part.inlineData;
          if (!inline?.data) continue;
          const rate = Number(/rate=(\d+)/.exec(inline.mimeType || '')?.[1]) || 24000;
          let bytes = b64ToBytes(inline.data);
          if (/wav/i.test(inline.mimeType || '')) bytes = bytes.subarray(44); // WAV başlığını at
          schedule(bytes, rate);
        }
      }
    }
  } finally {
    clearTimeout(timer);
  }
  if (!lastSource) throw new Error('Ses gelmedi');
  if (currentTts !== tts) return; // bu arada durduruldu
  if (ctx.state !== 'running') { stopGeminiAudio(); throw new Error('Ses çalınamadı (tarayıcı sesi engelledi)'); }
  await new Promise((res) => {
    lastSource.onended = res;
    setTimeout(res, Math.max(0, nextTime - ctx.currentTime) * 1000 + 3000); // onended kaybolursa takılma
  });
}

// 3D sahne bunu okuyarak pandanın ağzını sesle oynatır
let levelBuf = null;
window.yayamaz = {
  getLevel() {
    if (!audioAnalyser || !currentTts) return null;
    if (!levelBuf) levelBuf = new Uint8Array(audioAnalyser.fftSize);
    audioAnalyser.getByteTimeDomainData(levelBuf);
    let sum = 0;
    for (let i = 0; i < levelBuf.length; i++) { const v = (levelBuf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / levelBuf.length);
  },
};

function stopGeminiAudio() {
  if (!currentTts) return;
  try { currentTts.ctrl.abort(); } catch { /* yoksay */ }
  for (const s of currentTts.sources) { try { s.stop(); } catch { /* yoksay */ } }
  currentTts = null;
}

// --- Cihazın kendi sesi (yedek) ---
function speakDevice(text) {
  return new Promise((resolve) => {
    if (!synth) return resolve();
    synth.cancel();
    // Chrome uzun metinleri kesiyor; cümle cümle okuyoruz.
    const parts = text.match(/[^.!?…]+[.!?…]*/g) || [text];
    const voice = pickVoice();
    let left = parts.length;
    const done = () => { if (--left <= 0) resolve(); };
    // Bazı tarayıcılar onend'i hiç tetiklemiyor; emniyet için süre sınırı.
    setTimeout(resolve, 4000 + text.length * 120);
    speakDevice.keep = []; // Chrome'da çöp toplayıcı yüzünden onend kaybolmasın
    for (const p of parts) {
      const u = new SpeechSynthesisUtterance(p.trim());
      u.lang = 'tr-TR';
      if (voice) u.voice = voice;
      u.rate = Number(settings.rate) || 1;
      u.pitch = isChildVoice() ? 1.6 : 1; // cihaz sesinde de çocuksu ton
      u.onend = done; u.onerror = done;
      speakDevice.keep.push(u);
      synth.speak(u);
    }
  });
}

let speaking = false;
let speechToken = 0;
let ttsWarned = false;
async function speak(text) {
  const token = ++speechToken;
  const clean = cleanForSpeech(text || '');
  if (!clean) return;
  speaking = true;
  setState('speaking');
  pauseListening();
  try {
    if (settings.ttsEngine !== 'cihaz' && settings.apiKey) {
      try {
        await speakGemini(clean);
      } catch (err) {
        if (token !== speechToken || err.name === 'AbortError') return;
        console.warn('Gemini sesi kullanılamadı, cihaz sesine geçiliyor:', err);
        if (!ttsWarned) { ttsWarned = true; addMsg('err', 'Doğal ses şu an kullanılamadı (' + err.message + '), cihazın sesiyle devam ediyorum.'); }
        await speakDevice(clean);
      }
    } else {
      await speakDevice(clean);
    }
  } finally {
    if (token === speechToken) { // yerine yeni bir konuşma başlamadıysa
      speaking = false;
      afterTurn();
    }
  }
}

function stopSpeaking() {
  speechToken++;
  stopGeminiAudio();
  if (synth) synth.cancel();
  speaking = false;
}

// ---------------------------------------------------------------------------
// Dinleme (STT)
// ---------------------------------------------------------------------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let listening = false;
let busy = false;
let awaitingCommand = false;
let awaitTimer = null;

function startListening(mode) {
  if (!SR) {
    addMsg('err', 'Bu tarayıcı sesle dinlemeyi desteklemiyor. Chrome, Edge veya Safari kullanın ya da yazarak sorun.');
    return;
  }
  if (listening || busy || speaking) return;
  rec = new SR();
  rec.lang = 'tr-TR';
  rec.interimResults = true;
  rec.continuous = mode === 'wake';
  rec.maxAlternatives = 1;

  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) onHeard(r[0].transcript, mode);
      else interim += r[0].transcript;
    }
    ui.liveText.textContent = interim;
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      addMsg('err', 'Mikrofon izni verilmedi. Tarayıcı ayarlarından mikrofona izin verin.');
      ui.wake.checked = false;
    } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
      console.warn('SpeechRecognition hata:', e.error);
    }
  };
  rec.onend = () => {
    listening = false;
    ui.liveText.textContent = '';
    if (!busy && !speaking) {
      if (ui.wake.checked) setTimeout(() => startListening('wake'), 250);
      else setState('idle');
    }
  };

  try {
    rec.start();
    listening = true;
    setState(mode === 'wake' && !awaitingCommand ? 'wake' : 'listening');
  } catch (err) {
    console.warn(err);
  }
}

function pauseListening() {
  if (rec && listening) { try { rec.abort(); } catch { /* yoksay */ } }
  listening = false;
}

function onHeard(raw, mode) {
  const text = raw.trim();
  if (!text) return;
  if (mode !== 'wake') { handleUserText(text); return; }

  if (awaitingCommand) {
    clearTimeout(awaitTimer);
    awaitingCommand = false;
    handleUserText(text.replace(WAKE_RE, '') || text);
    return;
  }
  if (WAKE_RE.test(text)) {
    const rest = text.replace(WAKE_RE, '').trim();
    if (rest.length > 1) {
      handleUserText(rest);
    } else {
      awaitingCommand = true;
      setState('listening');
      speak('Efendim?');
      awaitTimer = setTimeout(() => { awaitingCommand = false; if (!busy && !speaking) setState('wake'); }, 9000);
    }
  }
}

function afterTurn() {
  if (busy || speaking) return;
  if (ui.wake.checked) startListening('wake');
  else setState('idle');
}

// ---------------------------------------------------------------------------
// Bilgisayar modülü (pc/george.py)
// ---------------------------------------------------------------------------
let pc = null; // { url, platform }

async function detectPc() {
  const candidates = [settings.pcUrl, location.origin].filter((u) => u && /^https?:/.test(u));
  for (const base of candidates) {
    try {
      const r = await fetch(base.replace(/\/$/, '') + '/api/durum', { headers: { 'X-George': '1' } });
      if (r.ok) {
        const d = await r.json();
        if (d.george) { pc = { url: base.replace(/\/$/, ''), platform: d.platform }; break; }
      }
    } catch { /* bağlantı yok */ }
  }
  ui.pcPill.className = 'pill ' + (pc ? 'on' : 'off');
  ui.pcPill.title = pc ? `Bilgisayar modülü bağlı (${pc.platform})` : 'Bilgisayar modülü bağlı değil';
}

async function pcCommand(name, args) {
  if (!pc) return { hata: 'Bilgisayar modülü bağlı değil. Bilgisayarda "python pc/yayamaz.py" çalıştırılmalı.' };
  const r = await fetch(pc.url + '/api/komut', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-George': '1' },
    body: JSON.stringify({ ad: name, args }),
  });
  return r.json();
}

// ---------------------------------------------------------------------------
// Araçlar (Gemini fonksiyon çağırma)
// ---------------------------------------------------------------------------
const S = (props, required = []) => ({ type: 'object', properties: props, required });

const TOOLS = {
  saat_ve_tarih: {
    description: 'Şu anki saati, tarihi ve günü verir.',
    parameters: S({}),
    run: () => {
      const d = new Date();
      return { tarih: d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), saat: d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) };
    },
  },
  hava_durumu: {
    description: 'Bir şehrin güncel hava durumunu ve bugünkü en düşük/en yüksek sıcaklığını getirir.',
    parameters: S({ sehir: { type: 'string', description: 'Şehir adı, örn. İstanbul' } }, ['sehir']),
    run: ({ sehir }) => fetchWeather(sehir),
  },
  web_sitesi_ac: {
    description: 'Verilen web adresini tarayıcıda açar.',
    parameters: S({ url: { type: 'string', description: 'Tam adres, https:// ile' } }, ['url']),
    run: ({ url }) => openUrl(url),
  },
  internette_ara: {
    description: 'İnternette Google ile arama yapar ve güncel bilgiyi özetleyip getirir: haberler, maç skorları, döviz/altın/kripto fiyatları, ürün fiyatları, etkinlikler, yeni çıkan film/oyun/şarkılar, kişiler ve senin bilmediğin veya güncel olabilecek her şey.',
    parameters: S({ sorgu: { type: 'string', description: 'Aranacak şey, açık ve net (örn. "bugün dolar TL kuru")' } }, ['sorgu']),
    run: ({ sorgu }) => searchWeb(sorgu),
  },
  google_ara: {
    description: 'Google arama sonuç sayfasını tarayıcıda açar. Yalnızca kullanıcı sayfayı açmanı isterse veya internette_ara başarısız olursa kullan.',
    parameters: S({ sorgu: { type: 'string' } }, ['sorgu']),
    run: ({ sorgu }) => openUrl('https://www.google.com/search?q=' + encodeURIComponent(sorgu)),
  },
  youtube_ac: {
    description: 'YouTube\'da şarkı/video arar ve sonuçları açar.',
    parameters: S({ sorgu: { type: 'string', description: 'Şarkı, sanatçı veya video adı' } }, ['sorgu']),
    run: ({ sorgu }) => openUrl('https://www.youtube.com/results?search_query=' + encodeURIComponent(sorgu)),
  },
  zamanlayici_kur: {
    description: 'Belirtilen süre sonra sesli hatırlatma yapan zamanlayıcı kurar. Uygulama açık kalmalıdır.',
    parameters: S({ saniye: { type: 'number', description: 'Kaç saniye sonra' }, mesaj: { type: 'string', description: 'Süre dolunca söylenecek mesaj' } }, ['saniye']),
    run: ({ saniye, mesaj }) => {
      const ms = Math.max(1, Number(saniye)) * 1000;
      const timer = { bitis: new Date(Date.now() + ms), mesaj: mesaj || 'Zamanlayıcı' };
      activeTimers.push(timer);
      hudEvents.dispatchEvent(new Event('tasks'));
      setTimeout(() => {
        activeTimers.splice(activeTimers.indexOf(timer), 1);
        hudEvents.dispatchEvent(new Event('tasks'));
        const m = mesaj || 'Zamanlayıcı doldu!';
        addMsg('bot', '⏰ ' + m);
        if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
        speak(m);
      }, ms);
      return { tamam: true, bitis: new Date(Date.now() + ms).toLocaleTimeString('tr-TR') };
    },
  },
  not_al: {
    description: 'Kullanıcının söylediği bir notu kaydeder.',
    parameters: S({ metin: { type: 'string' } }, ['metin']),
    run: ({ metin }) => {
      const notes = store.get('notes', []);
      notes.push({ metin, zaman: new Date().toLocaleString('tr-TR') });
      store.set('notes', notes);
      hudEvents.dispatchEvent(new Event('tasks'));
      return { tamam: true, not_sayisi: notes.length };
    },
  },
  notlari_oku: {
    description: 'Kaydedilmiş notları listeler.',
    parameters: S({}),
    run: () => ({ notlar: store.get('notes', []) }),
  },
  notlari_sil: {
    description: 'Tüm notları siler. Önce kullanıcıdan onay al.',
    parameters: S({}),
    run: () => { store.set('notes', []); hudEvents.dispatchEvent(new Event('tasks')); return { tamam: true }; },
  },
};

// --- WhatsApp: mesajı hazırlar, onay alır, WhatsApp'ı açar; Gönder'e kullanıcı basar ---
function parseContacts() {
  const list = [];
  for (const line of String(settings.contacts || '').split(/\n/)) {
    const m = line.match(/^\s*(.+?)\s*[:=]\s*\+?([\d\s]{8,})\s*$/);
    if (m) list.push({ ad: m[1], numara: m[2].replace(/\s/g, '') });
  }
  return list;
}
const normTr = (x) => String(x).toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();

async function whatsappFlow({ kisi, mesaj }) {
  let numara = null, ad = kisi;
  if (kisi && /^\+?[\d\s]{8,}$/.test(kisi)) numara = kisi.replace(/[\s+]/g, '');
  else if (kisi) {
    const c = parseContacts().find((x) => normTr(x.ad) === normTr(kisi)) || parseContacts().find((x) => normTr(x.ad).includes(normTr(kisi)) || normTr(kisi).includes(normTr(x.ad)));
    if (c) { numara = c.numara; ad = `${c.ad} (+${c.numara})`; }
  }
  const url = numara ? `https://wa.me/${numara}?text=${encodeURIComponent(mesaj || '')}` : `https://wa.me/?text=${encodeURIComponent(mesaj || '')}`;
  const info = CONFIRM_TOOLS.whatsapp_mesaj_hazirla({ __kisi: ad || null, mesaj });
  if (kisi && !numara) info.note = `"${kisi}" rehberde yok; WhatsApp'ta kişiyi siz seçeceksiniz. Onaylarsanız WhatsApp açılır, Gönder'e siz basarsınız.`;
  const { ok, opened } = await confirmAction(info, (viaClick) => {
    if (pc) return null; // bilgisayarda modül açar
    // sesle onaylanınca tarayıcı pencere açmayı engelleyebilir; o zaman bağlantı gösterilir
    const w = viaClick ? window.open(url, '_blank', 'noopener') : null;
    return !!w;
  });
  if (!ok) return { iptal: true, mesaj: 'Kullanıcı onaylamadı, mesaj hazırlanmadı.' };
  if (pc) await pcCommand('web_ac', { url });
  else if (!opened) addMsg('action', '💬 WhatsApp için dokunun:', url);
  return { tamam: true, acildi: true, kisi: ad || 'kullanıcı seçecek', not: 'WhatsApp açıldı; mesaj hazır, Gönder tuşuna kullanıcı basacak. Mesajın gönderildiğini söyleme.' };
}

const EXTRA_TOOLS = {
  whatsapp_mesaj_hazirla: {
    description: 'Birine WhatsApp mesajı hazırlar. Kullanıcıya onay kartı gösterilir; onaylarsa WhatsApp mesaj yazılı olarak açılır ve Gönder\'e kullanıcı basar. Mesajı göndermez, gelen mesajları okuyamaz.',
    parameters: S({ kisi: { type: 'string', description: 'Kişinin rehberdeki adı (örn. "Annem") veya ülke kodlu numarası' }, mesaj: { type: 'string', description: 'Mesaj metni' } }, ['mesaj']),
  },
  takvim_oku: {
    description: 'Kullanıcının Google Takvim etkinliklerini okur (bugün, yarın, bu hafta vb.).',
    parameters: S({ baslangic: { type: 'string', description: 'ISO tarih (YYYY-MM-DD), varsayılan bugün' }, gun_sayisi: { type: 'number', description: 'Kaç gün (varsayılan 1)' } }),
  },
  takvim_ekle: {
    description: 'Google Takvim\'e etkinlik ekler. Kullanıcıya onay kartı gösterilir.',
    parameters: S({
      baslik: { type: 'string' },
      baslangic: { type: 'string', description: 'Yerel saatle ISO tarih-saat, örn. 2026-12-03T15:00' },
      bitis: { type: 'string', description: 'Yerel saatle ISO tarih-saat; yoksa 1 saat sonrası' },
      aciklama: { type: 'string' },
    }, ['baslik', 'baslangic']),
  },
  gmail_oku: {
    description: 'Kullanıcının Gmail kutusundaki e-postaları listeler (gönderen, konu, kısa özet). Varsayılan: son 2 günün okunmamışları.',
    parameters: S({ adet: { type: 'number', description: 'En fazla kaç e-posta (1-10)' }, sorgu: { type: 'string', description: 'Gmail arama sorgusu, örn. "from:ahmet" veya "is:unread"' } }),
  },
  gmail_gonder: {
    description: 'Gmail ile e-posta gönderir. Kullanıcıya onay kartı gösterilir; onaylamazsa gönderilmez.',
    parameters: S({ kime: { type: 'string', description: 'E-posta adresi' }, konu: { type: 'string' }, metin: { type: 'string' } }, ['kime', 'konu', 'metin']),
  },
  youtube_oynat: {
    description: 'YouTube\'da şarkı/video bulup doğrudan açar (Google bağlıysa ilk videoyu, değilse arama sonuçlarını).',
    parameters: S({ sorgu: { type: 'string', description: 'Şarkı, sanatçı veya video' } }, ['sorgu']),
  },
};

// Yalnızca bilgisayar modülü bağlıyken kullanılabilen araçlar
const PC_TOOLS = {
  program_ac: {
    description: 'Bilgisayarda bir program açar (örn. chrome, not defteri, hesap makinesi, spotify, discord, steam, vs code, word, excel, paint, dosya gezgini).',
    parameters: S({ ad: { type: 'string', description: 'Programın adı' } }, ['ad']),
  },
  program_kapat: {
    description: 'Bilgisayarda açık bir programı kapatır.',
    parameters: S({ ad: { type: 'string' } }, ['ad']),
  },
  ses_ayarla: {
    description: 'Bilgisayarın ses düzeyini ayarlar.',
    parameters: S({
      islem: { type: 'string', enum: ['ayarla', 'artir', 'azalt', 'sessiz', 'sesi_ac'] },
      seviye: { type: 'number', description: 'islem=ayarla için 0-100 arası; artir/azalt için adım (varsayılan 10)' },
    }, ['islem']),
  },
  medya_kontrol: {
    description: 'Çalan müzik/videoyu kontrol eder.',
    parameters: S({ islem: { type: 'string', enum: ['oynat_duraklat', 'sonraki', 'onceki'] } }, ['islem']),
  },
  sistem_bilgisi: {
    description: 'Bilgisayarın işletim sistemi, pil, disk ve bellek bilgisini verir.',
    parameters: S({}),
  },
  klasor_ac: {
    description: 'Bilgisayarda bir klasörü açar.',
    parameters: S({ klasor: { type: 'string', enum: ['masaustu', 'indirilenler', 'belgeler', 'resimler', 'muzik', 'videolar', 'ana_klasor'] } }, ['klasor']),
  },
  ekran_goruntusu_al: {
    description: 'Ekran görüntüsü alıp Resimler klasörüne kaydeder.',
    parameters: S({}),
  },
  dosya_olustur: {
    description: 'Masaüstünde bir metin dosyası oluşturur.',
    parameters: S({ ad: { type: 'string', description: 'Dosya adı, örn. alisveris.txt' }, icerik: { type: 'string' } }, ['ad', 'icerik']),
  },
  bilgisayari_kilitle: {
    description: 'Bilgisayarın ekranını kilitler.',
    parameters: S({}),
  },
  bilgisayari_kapat: {
    description: 'Bilgisayarı kapatır veya yeniden başlatır. MUTLAKA önce kullanıcıdan sesli onay al; onay alınmadan onaylandi=true gönderme.',
    parameters: S({
      yeniden_baslat: { type: 'boolean' },
      onaylandi: { type: 'boolean', description: 'Kullanıcı açıkça onay verdiyse true' },
    }, ['onaylandi']),
  },
};

const WMO = {
  0: 'Açık', 1: 'Az bulutlu', 2: 'Parçalı bulutlu', 3: 'Kapalı', 45: 'Sisli', 48: 'Kırağılı sis',
  51: 'Hafif çisenti', 53: 'Çisenti', 55: 'Yoğun çisenti', 61: 'Hafif yağmur', 63: 'Yağmurlu', 65: 'Kuvvetli yağmur',
  66: 'Dondurucu yağmur', 67: 'Dondurucu yağmur', 71: 'Hafif kar', 73: 'Karlı', 75: 'Yoğun kar', 77: 'Kar taneleri',
  80: 'Sağanak', 81: 'Sağanak', 82: 'Şiddetli sağanak', 85: 'Kar sağanağı', 86: 'Kar sağanağı',
  95: 'Gök gürültülü', 96: 'Dolu ve fırtına', 99: 'Dolu ve fırtına',
};

async function fetchWeather(sehir, coords) {
  let p;
  if (coords) {
    p = { name: 'Bulunduğunuz konum', country: '', latitude: coords.latitude, longitude: coords.longitude };
  } else {
    const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name=${encodeURIComponent(sehir)}`)).json();
    p = g.results?.[0];
    if (!p) return { hata: 'Şehir bulunamadı' };
  }
  const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`)).json();
  const result = {
    yer: [p.name, p.country].filter(Boolean).join(', '),
    koordinat: { enlem: p.latitude, boylam: p.longitude },
    durum: WMO[w.current?.weather_code] || 'Bilinmiyor',
    simdi: w.current,
    bugun: w.daily,
  };
  lastWeather = result;
  hudEvents.dispatchEvent(new CustomEvent('weather', { detail: result }));
  return result;
}

async function openUrl(url) {
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  if (pc) {
    const r = await pcCommand('web_ac', { url });
    if (!r.hata) return { tamam: true, acildi: url };
  }
  const w = window.open(url, '_blank', 'noopener');
  if (!w) addMsg('action', '🔗 ' + url, url); // açılır pencere engellendiyse bağlantı göster
  return { tamam: true, acildi: url, not: w ? undefined : 'Kullanıcının bağlantıya dokunması gerekiyor' };
}

// İnternette arama: Gemini'nin Google Arama özelliğiyle ayrı bir istek
async function searchWeb(sorgu) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: `${sorgu}\n\nGüncel bilgiyi internette ara ve Türkçe, kısa ve öz özetle. Tarihleri, sayıları ve birimleri açıkça yaz.` }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
  };
  const models = [settings.model || DEFAULT_MODEL, FALLBACK_MODEL].filter((m, i, a) => a.indexOf(m) === i);
  let lastErr = 'Arama yapılamadı';
  for (const model of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25000),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        lastErr = r.status === 429 ? 'Günlük ücretsiz arama sınırı doldu' : (d.error?.message || `HTTP ${r.status}`);
        if (r.status === 429 || r.status === 400 || r.status === 403) break;
        continue;
      }
      const c = d.candidates?.[0];
      const ozet = (c?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
      if (!ozet) { lastErr = 'Sonuç bulunamadı'; continue; }
      const kaynaklar = (c.groundingMetadata?.groundingChunks || [])
        .map((ch) => ch.web).filter((w) => w?.uri)
        .slice(0, 4);
      showSources(kaynaklar);
      return { ozet, kaynaklar: kaynaklar.map((w) => w.title || w.uri) };
    } catch (err) {
      lastErr = err.name === 'TimeoutError' ? 'Arama çok uzun sürdü' : String(err.message || err);
    }
  }
  return { hata: lastErr, oneri: 'Kullanıcıya aramanın yapılamadığını söyle ve google_ara ile Google sayfasını aç.' };
}

function showSources(list) {
  if (!list.length) return;
  const el = document.createElement('div');
  el.className = 'msg action sources';
  el.append('🔎 Kaynaklar: ');
  list.forEach((w, i) => {
    if (i) el.append(' · ');
    const a = document.createElement('a');
    a.href = w.uri; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = w.title || 'kaynak';
    el.append(a);
  });
  ui.log.append(el);
  ui.log.scrollTop = ui.log.scrollHeight;
}

function toolDeclarations() {
  const all = { ...TOOLS, ...EXTRA_TOOLS, ...(pc ? PC_TOOLS : {}) };
  delete all.youtube_ac; // youtube_oynat kullanılır
  return Object.entries(all).map(([name, t]) => ({ name, description: t.description, parameters: t.parameters }));
}

// ---------------------------------------------------------------------------
// Onay: Yayamaz bu işlemleri kullanıcıya sormadan ASLA yapmaz
// ---------------------------------------------------------------------------
const CONFIRM_TOOLS = {
  whatsapp_mesaj_hazirla: (a) => ({ icon: '💬', title: 'WhatsApp mesajı', body: `Kime: ${a.__kisi || a.kisi || 'WhatsApp\'ta seçeceğiniz kişi'}\n\n${a.mesaj || ''}`, note: 'Onaylarsanız WhatsApp açılır, Gönder\'e siz basarsınız.' }),
  gmail_gonder: (a) => ({ icon: '✉️', title: 'E-posta gönderilsin mi?', body: `Kime: ${a.kime}\nKonu: ${a.konu}\n\n${a.metin}` }),
  takvim_ekle: (a) => ({ icon: '📅', title: 'Takvime eklensin mi?', body: `${a.baslik}\n${fmtDate(a.baslangic)}${a.bitis ? ' → ' + fmtDate(a.bitis) : ''}${a.aciklama ? '\n\n' + a.aciklama : ''}` }),
  notlari_sil: () => ({ icon: '🗑️', title: 'Tüm notlar silinsin mi?', body: 'Kaydedilmiş bütün notlarınız silinecek.' }),
  program_kapat: (a) => ({ icon: '🖥️', title: 'Program kapatılsın mı?', body: `${a.ad} kapatılacak. Kaydedilmemiş işler kaybolabilir.` }),
  dosya_olustur: (a) => ({ icon: '📄', title: 'Masaüstüne dosya oluşturulsun mu?', body: `${a.ad}\n\n${a.icerik}` }),
  bilgisayari_kilitle: () => ({ icon: '🔒', title: 'Bilgisayar kilitlensin mi?', body: 'Ekran kilitlenecek.' }),
  bilgisayari_kapat: (a) => ({ icon: '⏻', title: a.yeniden_baslat ? 'Bilgisayar yeniden başlatılsın mı?' : 'Bilgisayar kapatılsın mı?', body: 'Kaydedilmemiş işler kaybolabilir.' }),
};

function fmtDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso || '') : d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Onay kartını gösterir; düğmeyle ya da sesle ("evet"/"hayır") cevaplanır.
 *  onYes: onay düğmesine basıldığı anda çalışır (telefonda pencere açabilmek için). */
function confirmAction({ icon, title, body, note }, onYes) {
  return new Promise((resolve) => {
    const dlg = $('confirm');
    $('confirmIcon').textContent = icon || '🐾';
    $('confirmTitle').textContent = title;
    $('confirmBody').textContent = body + (note ? `\n\n${note}` : '');
    let done = false;
    let rec2 = null;
    const finish = (ok, viaClick) => {
      if (done) return;
      done = true;
      try { rec2?.abort(); } catch { /* yoksay */ }
      if (dlg.open) dlg.close();
      let opened = null;
      if (ok && onYes) opened = onYes(viaClick);
      resolve({ ok, opened });
    };
    $('confirmYes').onclick = (e) => { e.preventDefault(); finish(true, true); };
    $('confirmNo').onclick = (e) => { e.preventDefault(); finish(false, true); };
    dlg.oncancel = () => finish(false, true);
    dlg.showModal();
    // sesli onay
    speak(`${title} Onaylıyor musunuz?`).then(() => {
      if (done || !SR) return;
      setState('listening');
      rec2 = new SR();
      rec2.lang = 'tr-TR';
      rec2.onresult = (e) => {
        const t = e.results[0][0].transcript.toLowerCase();
        if (/\b(evet|onayl[ıi]yorum|onayla|tamam|olur|gönder|kabul)\b/.test(t)) finish(true, false);
        else if (/\b(hay[ıi]r|iptal|vazgeç|istemiyorum|dur)\b/.test(t)) finish(false, false);
      };
      try { rec2.start(); } catch { /* yoksay */ }
    });
  });
}

async function runTool(name, args) {
  args = args || {};
  try {
    if (CONFIRM_TOOLS[name]) {
      if (name === 'whatsapp_mesaj_hazirla') return await whatsappFlow(args);
      const { ok } = await confirmAction(CONFIRM_TOOLS[name](args));
      if (!ok) return { iptal: true, mesaj: 'Kullanıcı onaylamadı, işlem yapılmadı.' };
      if (name === 'bilgisayari_kapat') args.onaylandi = true;
    }
    if (TOOLS[name]) return await TOOLS[name].run(args || {});
    if (PC_TOOLS[name]) return await pcCommand(name, args || {});
    if (EXTRA_TOOLS[name] && window.googleTools?.[name]) return await window.googleTools[name](args);
    return { hata: 'Bilinmeyen araç: ' + name };
  } catch (err) {
    return { hata: String(err.message || err) };
  }
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------
let history = [];

function systemPrompt() {
  const now = new Date().toLocaleString('tr-TR', { dateStyle: 'full', timeStyle: 'short' });
  return [
    'Senin adın Yayamaz. Ormanda, bacası tüten küçük bir evin yanında yaşayan, sevimli, neşeli ve çok zeki bir kızıl pandasın. Aynı zamanda kullanıcının kişisel sesli asistanısın. Kendini tanıtırken "Ben Yayamaz" de.',
    'Her zaman Türkçe konuş. Sıcak, samimi ve tatlı ol; ara sıra küçük panda esprileri yapabilirsin (bambu, ağaç, kuyruk gibi) ama abartma.',
    'ÇOK ÖNEMLİ: Mesaj, e-posta, takvim gibi bir şey gönderme veya değiştirme işlemlerinde sistem kullanıcıya onay kartı gösterir. Onaylanmadıysa işlemi yapılmış gibi anlatma. WhatsApp mesajlarını sen göndermezsin; WhatsApp\'ı açarsın, Gönder\'e kullanıcı basar.',
    window.googleTools?.connected() ? 'Google hesabı bağlı: takvim, Gmail ve YouTube araçlarını kullanabilirsin.' : 'Google hesabı bağlı değil: takvim veya Gmail istenirse araç hata verir; o zaman kullanıcıya Ayarlar\'dan "Google ile bağlan" demesini söyle.',
    'Cevapların sesli okunacak: kısa ve doğal konuş (genelde 1-3 cümle), madde işareti, markdown, emoji veya link yazma.',
    'Günlük konuşma dilinde, akıcı ve sıcak cümleler kur; resmi, robot gibi veya ezber cümleler kurma. Sayıları ve kısaltmaları okunduğu gibi yaz (ör. "yüzde otuz", "saat on dört otuz").',
    'Bir işlem istenirse uygun aracı hemen çağır, sonra ne yaptığını tek cümleyle söyle.',
    pc
      ? `Bilgisayar modülü bağlı (${pc.platform}): program açma, ses ayarı, klasör açma gibi bilgisayar komutlarını yapabilirsin.`
      : 'Bilgisayar modülü bağlı değil: program açma, ses ayarı gibi bilgisayar komutları istenirse bunun için bilgisayarda "python pc/yayamaz.py" çalıştırılması gerektiğini söyle.',
    'Güncel bilgi gerektiren sorularda (haberler, skorlar, döviz, fiyatlar, yeni çıkan şeyler, bilmediğin konular) internette_ara aracını kullan, sonucu kendi cümlelerinle 1-3 cümlede söyle ve gerekirse bilginin tarihini belirt. Arama başarısız olursa bunu kibarca söyle ve google_ara ile sayfayı aç.',
    `Şu an: ${now}.`,
  ].join('\n');
}

async function callGemini(contents) {
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt() }] },
    contents,
    tools: [{ functionDeclarations: toolDeclarations() }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
  };
  const models = [settings.model || DEFAULT_MODEL, FALLBACK_MODEL].filter((m, i, a) => a.indexOf(m) === i);
  let lastErr;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (err) {
        lastErr = err.name === 'TimeoutError' ? new Error('Model çok geç cevap verdi') : err;
        break; // zaman aşımı/ağ hatası: sıradaki modeli dene
      }
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        const content = d.candidates?.[0]?.content;
        if (content) return content;
        lastErr = new Error('Model boş cevap döndü' + (d.promptFeedback?.blockReason ? ` (${d.promptFeedback.blockReason})` : ''));
        break;
      }
      lastErr = new Error(d.error?.message || `HTTP ${r.status}`);
      if (r.status === 400 || r.status === 403) throw lastErr; // anahtar hatası: tekrar denemenin anlamı yok
      if (r.status !== 503 && r.status !== 429 && r.status !== 500) break;
      await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function trimHistory() {
  // Son ~20 kullanıcı mesajını tut; kesme noktası bir kullanıcı metin mesajı olmalı.
  const MAX = 60;
  if (history.length <= MAX) return;
  let i = history.length - MAX;
  while (i < history.length && !(history[i].role === 'user' && history[i].parts.some((p) => p.text))) i++;
  history = history.slice(i);
}

async function handleUserText(text) {
  if (busy) return;
  if (!settings.apiKey) {
    addMsg('err', 'Önce ⚙ Ayarlar\'dan Gemini API anahtarınızı girin.');
    ui.dialog.showModal();
    return;
  }
  busy = true;
  pauseListening();
  addMsg('user', text);
  setState('thinking');
  history.push({ role: 'user', parts: [{ text }] });

  let reply = '';
  try {
    for (let step = 0; step < 6; step++) {
      const content = await callGemini(history);
      content.role = 'model';
      history.push(content); // thoughtSignature dahil olduğu gibi saklanmalı
      const calls = (content.parts || []).filter((p) => p.functionCall).map((p) => p.functionCall);
      const textOut = (content.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
      if (!calls.length) { reply = textOut; break; }
      if (textOut) addMsg('bot', textOut);
      const responses = [];
      for (const c of calls) {
        addMsg('action', `⚡ ${c.name} ${Object.keys(c.args || {}).length ? JSON.stringify(c.args) : ''}`);
        const result = await runTool(c.name, c.args);
        const fr = { name: c.name, response: { sonuc: result } };
        if (c.id) fr.id = c.id;
        responses.push({ functionResponse: fr });
      }
      history.push({ role: 'user', parts: responses });
    }
  } catch (err) {
    console.error(err);
    history.pop();
    busy = false;
    setState('error');
    addMsg('err', 'Hata: ' + err.message);
    setTimeout(afterTurn, 1500);
    return;
  }
  trimHistory();
  busy = false;
  if (!reply) reply = 'Tamamdır!';
  addMsg('bot', reply);
  await speak(reply);
}

// ---------------------------------------------------------------------------
// Olaylar
// ---------------------------------------------------------------------------
ui.core.addEventListener('click', () => {
  if (speaking) { stopSpeaking(); afterTurn(); return; }
  if (busy) return;
  if (listening && !ui.wake.checked) { pauseListening(); setState('idle'); return; }
  if (listening && ui.wake.checked) { pauseListening(); }
  // iOS'ta ses ilk dokunuşta "açılmalı"
  getAudioCtx();
  if (synth && !synth.speaking) synth.speak(new SpeechSynthesisUtterance(''));
  startListening('once');
});

ui.wake.addEventListener('change', () => {
  store.set('wake', ui.wake.checked);
  pauseListening();
  if (ui.wake.checked) startListening('wake');
  else setState('idle');
});

ui.textForm.addEventListener('submit', (e) => {
  e.preventDefault();
  getAudioCtx();
  const t = ui.textInput.value.trim();
  if (!t) return;
  ui.textInput.value = '';
  handleUserText(t);
});

$('settingsBtn').addEventListener('click', () => {
  $('apiKey').value = settings.apiKey;
  $('model').value = settings.model;
  $('rate').value = settings.rate;
  $('pcUrl').value = settings.pcUrl;
  $('ttsEngine').value = settings.ttsEngine;
  $('ttsVoice').value = settings.ttsVoice;
  $('voiceStyle').value = settings.voiceStyle;
  $('city').value = settings.city;
  $('googleClientId').value = settings.googleClientId;
  $('contacts').value = settings.contacts;
  $('timePreview').value = settings.timePreview;
  loadVoices();
  ui.dialog.showModal();
});

$('saveBtn').addEventListener('click', () => {
  settings.apiKey = $('apiKey').value.trim();
  settings.model = $('model').value.trim() || DEFAULT_MODEL;
  settings.voice = $('voice').value;
  settings.rate = Number($('rate').value);
  settings.pcUrl = $('pcUrl').value.trim();
  settings.ttsEngine = $('ttsEngine').value;
  settings.ttsVoice = $('ttsVoice').value;
  settings.voiceStyle = $('voiceStyle').value;
  settings.city = $('city').value.trim();
  settings.googleClientId = $('googleClientId').value.trim();
  settings.contacts = $('contacts').value;
  settings.timePreview = $('timePreview').value;
  window.pandaScene?.setTimeOverride(settings.timePreview);
  for (const k of Object.keys(settings)) store.set(k, settings[k]);
  detectPc();
  hudEvents.dispatchEvent(new Event('settings'));
});

// Gemini ses listesi + önizleme
for (const [name, desc] of GEMINI_VOICES) {
  const o = document.createElement('option');
  o.value = name; o.textContent = `${name} (${desc})`;
  $('ttsVoice').append(o);
}
$('previewBtn').addEventListener('click', async () => {
  getAudioCtx();
  const prev = { ...settings };
  settings.apiKey = $('apiKey').value.trim() || settings.apiKey;
  settings.ttsEngine = $('ttsEngine').value;
  settings.ttsVoice = $('ttsVoice').value;
  settings.voiceStyle = $('voiceStyle').value;
  stopSpeaking();
  await speak('Merhaba! Ben Yayamaz, ormanda yaşayan küçük bir kızıl pandayım. Sesim nasıl, beğendin mi?');
  Object.assign(settings, { apiKey: prev.apiKey, ttsEngine: prev.ttsEngine, ttsVoice: prev.ttsVoice, voiceStyle: prev.voiceStyle });
});

$('clearBtn').addEventListener('click', () => {
  history = [];
  ui.log.innerHTML = '';
  ui.dialog.close();
});

// ---------------------------------------------------------------------------
// Başlangıç
// ---------------------------------------------------------------------------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

(async function init() {
  setState('idle');
  await detectPc();
  if (!SR) addMsg('err', 'Bu tarayıcıda sesli dinleme yok; yazarak konuşabilirsiniz. (Önerilen: Chrome veya Edge)');
  if (!settings.apiKey) {
    addMsg('bot', 'Merhaba! Ben Yayamaz 🐾 Başlamak için ⚙️ Ayarlar\'dan ücretsiz Gemini API anahtarını girer misin?');
  } else {
    addMsg('bot', 'Merhaba! Ben Yayamaz 🐾 Konuşmak için mikrofona ya da bana dokun.');
  }
  if (store.get('wake', false) && SR) { ui.wake.checked = true; startListening('wake'); }
})();
