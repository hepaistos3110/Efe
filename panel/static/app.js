"use strict";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const STATE_TR = {uploading:"Yükleniyor", queued:"Sırada", running:"Çalışıyor", review:"Onay bekliyor", failed:"Durdu"};
let STAGES = [], es = null, openLogs = new Set(), timer = null;

async function api(path, opt = {}) {
  const r = await fetch(path, {credentials: "same-origin", ...opt,
    headers: opt.body && !(opt.body instanceof FormData) ? {"Content-Type": "application/json"} : {}});
  if (r.status === 401 && path !== "/api/login") { showLogin(); throw new Error("giriş gerekli"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || data.error || ("Hata " + r.status));
  return data;
}

// ---------------- giriş
function showLogin() { $("#app").hidden = true; $("#login").hidden = false; if (es) es.close(); $("#pw").focus(); }
async function showApp() { $("#login").hidden = true; $("#app").hidden = false; await refresh(); live(); ytStatus(); }
$("#loginForm").onsubmit = async e => {
  e.preventDefault(); $("#loginErr").textContent = "";
  try { await api("/api/login", {method: "POST", body: JSON.stringify({password: $("#pw").value})});
        $("#pw").value = ""; showApp(); }
  catch (err) { $("#loginErr").textContent = err.message; }
};
$("#logout").onclick = async () => { await api("/api/logout", {method: "POST"}); showLogin(); };

// ---------------- canlı bağlantı
function live() {
  if (es) es.close();
  es = new EventSource("/api/events");
  es.onopen = () => { $("#live").className = "pill on"; };
  es.onmessage = () => { clearTimeout(timer); timer = setTimeout(refresh, 150); };
  es.onerror = () => { $("#live").className = "pill off";
    setTimeout(async () => { try { await api("/api/me"); live(); } catch {} }, 4000); es.close(); };
}
async function ytStatus(refresh = 0) {
  try { const s = await api("/api/youtube?refresh=" + refresh);
    $("#yt").textContent = s.connected ? "▶ " + s.channel : "YouTube bağlı değil";
    $("#yt").className = "pill " + (s.connected ? "on" : "off");
    $("#yt").title = s.connected ? "YouTube kanalı bağlı" : "PC'de Panel-YouTube-Bagla.bat'ı çalıştır";
  } catch {}
}

// ---------------- yükleme
let picked = [];
const drop = $("#drop");
$("#files").onchange = e => pick(e.target.files);
["dragenter","dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave","drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => pick(e.dataTransfer.files));
function pick(fl) {
  picked = [...fl].filter(f => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i.test(f.name));
  $("#dropText").textContent = picked.length
    ? picked.map(f => `${f.name} (${(f.size/1e6).toFixed(1)} MB)`).join(", ")
    : "Videoları buraya sürükle ya da seç";
}
$("#upForm").onsubmit = e => {
  e.preventDefault();
  if (!picked.length) { alert("Önce video seç"); return; }
  const fd = new FormData();
  picked.forEach(f => fd.append("files", f));
  ["title","note","format","count"].forEach(k => fd.append(k, $("#" + k).value));
  const xhr = new XMLHttpRequest();
  xhr.open("POST", "/api/jobs");
  $("#upBtn").disabled = true; $("#upBarWrap").hidden = false;
  xhr.upload.onprogress = ev => { if (ev.lengthComputable) { const p = Math.round(ev.loaded / ev.total * 100);
    $("#upBar").style.width = p + "%"; $("#upPct").textContent = "%" + p; } };
  xhr.onload = () => {
    $("#upBtn").disabled = false; $("#upBarWrap").hidden = true; $("#upBar").style.width = "0";
    if (xhr.status === 200) { picked = []; $("#upForm").reset(); pick([]); refresh(); }
    else { let m = "Yükleme başarısız"; try { m = JSON.parse(xhr.responseText).detail || m; } catch {} alert(m); }
  };
  xhr.onerror = () => { $("#upBtn").disabled = false; $("#upBarWrap").hidden = true; alert("Bağlantı koptu"); };
  xhr.send(fd);
};

// ---------------- iş listesi
async function refresh() {
  let data; try { data = await api("/api/jobs"); } catch { return; }
  STAGES = data.stages;
  const box = $("#jobs"), seen = new Set();
  $("#empty").hidden = data.jobs.length > 0;
  data.jobs.forEach((j, i) => {
    seen.add(j.id);
    let el = document.getElementById("j-" + j.id);
    if (!el) { el = document.createElement("div"); el.id = "j-" + j.id; el.className = "card job"; el.innerHTML = skeleton(j); bind(el, j.id); }
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    paint(el, j);
  });
  [...box.children].forEach(c => { if (!seen.has(c.id.slice(2))) c.remove(); });
  for (const id of openLogs) loadFullLog(id);
}

function skeleton(j) {
  return `<div class="job-head"><div><div class="job-title"></div><div class="muted small meta"></div></div>
    <div class="actions"><span class="state"></span>
      <button class="ghost small b-cancel">İptal</button><button class="ghost small b-retry">Yeniden dene</button>
      <button class="ghost small b-log">Ayrıntılı kayıt</button><button class="ghost small b-del">Sil</button></div></div>
    <div class="steps"></div>
    <div class="bar"><div class="pbar"></div><span class="ppct"></span></div>
    <div class="detail"></div>
    <div class="log"></div>
    <div class="outs"></div>
    <div class="fb" hidden><textarea rows="2" placeholder="Değişiklik iste: ör. 'kancayı daha sert yap, müziği değiştir, 5 sn kısalt'"></textarea>
      <button class="blue b-fb">Gönder</button></div>`;
}

function bind(el, id) {
  el.querySelector(".b-cancel").onclick = async () => { if (confirm("İş iptal edilsin mi?")) await act(`/api/jobs/${id}/cancel`); };
  el.querySelector(".b-retry").onclick = () => act(`/api/jobs/${id}/retry`);
  el.querySelector(".b-del").onclick = async () => { if (confirm("İş ve tüm dosyaları silinsin mi?")) { await act(`/api/jobs/${id}`, "DELETE"); } };
  el.querySelector(".b-log").onclick = () => { openLogs.has(id) ? openLogs.delete(id) : openLogs.add(id); el.querySelector(".log").classList.toggle("big", openLogs.has(id)); refresh(); };
  el.querySelector(".b-fb").onclick = async () => {
    const ta = el.querySelector(".fb textarea"); if (!ta.value.trim()) return;
    if (await act(`/api/jobs/${id}/feedback`, "POST", {text: ta.value})) ta.value = "";
  };
}

async function act(url, method = "POST", body) {
  try { await api(url, {method, body: body ? JSON.stringify(body) : undefined}); refresh(); return true; }
  catch (e) { alert(e.message); return false; }
}

const fmtTime = t => new Date(t * 1000).toLocaleString("tr-TR", {day:"2-digit", month:"short", hour:"2-digit", minute:"2-digit"});
function dur(s) { s = Math.max(0, Math.round(s)); const h = Math.floor(s/3600), m = Math.floor(s%3600/60); return h ? `${h} sa ${m} dk` : `${m} dk`; }

function logHtml(log) {
  return log.map(l => `<div class="${esc(l.k)}">${new Date(l.t*1000).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})}  ${esc(l.m)}</div>`).join("");
}

function paint(el, j) {
  el.querySelector(".job-title").textContent = j.title;
  const extra = j.state === "running" && j.started_at ? ` · ${dur(Date.now()/1000 - j.started_at)} sürüyor` : "";
  el.querySelector(".meta").textContent = `${fmtTime(j.created)} · ${j.inputs.length} referans · ${j.count} video${j.cost_usd ? " · $" + j.cost_usd.toFixed(2) : ""}${extra}`;
  const st = el.querySelector(".state"); st.textContent = STATE_TR[j.state] || j.state; st.className = "state " + j.state;
  el.querySelector(".b-cancel").hidden = !["running","queued"].includes(j.state);
  el.querySelector(".b-retry").hidden = j.state !== "failed";
  el.querySelector(".b-del").hidden = j.state === "running";
  const idx = STAGES.findIndex(s => s[0] === j.stage);
  el.querySelector(".steps").innerHTML = STAGES.map(([k, n], i) => {
    const cls = j.state === "review" || i < idx ? "done" : (i === idx && j.state === "running" ? "now" : (i === idx ? "now" : ""));
    return `<div class="step ${cls}"><i></i>${esc(n)}</div>`; }).join("");
  el.querySelector(".pbar").style.width = (j.percent || 0) + "%";
  el.querySelector(".ppct").textContent = "%" + (j.percent || 0);
  el.querySelector(".detail").textContent = j.detail || "";
  if (!openLogs.has(j.id)) { const lg = el.querySelector(".log"); lg.innerHTML = logHtml(j.log); lg.scrollTop = lg.scrollHeight; }
  el.querySelector(".fb").hidden = !["review","failed"].includes(j.state) || !j.outputs.length;
  paintOutputs(el, j);
}

async function loadFullLog(id) {
  try { const j = await api(`/api/jobs/${id}`); const lg = document.querySelector(`#j-${id} .log`);
    if (!lg) return; const atBottom = lg.scrollHeight - lg.scrollTop - lg.clientHeight < 30;
    lg.innerHTML = logHtml(j.log); if (atBottom) lg.scrollTop = lg.scrollHeight; } catch {}
}

function paintOutputs(el, j) {
  const box = el.querySelector(".outs");
  const keys = new Set();
  j.outputs.forEach(o => {
    const key = o.file + ":" + o.size; keys.add(key);
    let oe = [...box.children].find(c => c.dataset.key === key);
    if (!oe) {
      [...box.children].filter(c => c.dataset.file === o.file).forEach(c => c.remove());
      oe = document.createElement("div"); oe.className = "out"; oe.dataset.key = key; oe.dataset.file = o.file;
      const m = o.meta || {}, src = `/api/jobs/${j.id}/out/${encodeURIComponent(o.file)}`;
      oe.innerHTML = `<video controls preload="metadata" playsinline src="${src}"></video>
        <div class="t">${esc(m.title || o.file)}</div>
        <div class="s">${esc(m.summary || "")} <span class="muted">(${(o.size/1e6).toFixed(1)} MB)</span></div>
        <div class="actions"><a href="${src}?dl=1"><button class="ghost small" type="button">⬇ İndir</button></a></div>
        <details><summary>YouTube bilgileri ve onay</summary>
          <input class="y-title" maxlength="100" placeholder="Başlık">
          <textarea class="y-desc" rows="4" placeholder="Açıklama"></textarea>
          <input class="y-tags" placeholder="Etiketler (virgülle)">
          <div class="actions"><select class="y-priv" style="width:auto">
            <option value="public">Herkese açık</option><option value="unlisted">Liste dışı</option><option value="private">Özel</option></select>
            <button class="green small y-go">✔ Onayla ve YouTube'a at</button></div>
        </details>
        <div class="ytres"></div>`;
      oe.querySelector(".y-title").value = m.title || "";
      oe.querySelector(".y-desc").value = m.description || "";
      oe.querySelector(".y-tags").value = (m.tags || []).join(", ");
      oe.querySelector(".y-go").onclick = async () => {
        const priv = oe.querySelector(".y-priv");
        if (!confirm(`"${oe.querySelector(".y-title").value}" YouTube kanalına ${priv.options[priv.selectedIndex].text.toLowerCase()} olarak yüklensin mi?`)) return;
        await act(`/api/jobs/${j.id}/out/${encodeURIComponent(o.file)}/youtube`, "POST", {
          privacy: priv.value, title: oe.querySelector(".y-title").value,
          description: oe.querySelector(".y-desc").value, tags: oe.querySelector(".y-tags").value });
      };
      box.appendChild(oe);
    }
    const u = (j.uploads || {})[o.file] || {};
    const res = oe.querySelector(".ytres"), go = oe.querySelector(".y-go");
    go.disabled = u.state === "uploading" || u.state === "done";
    res.innerHTML = u.state === "uploading" ? `⏫ YouTube'a yükleniyor… %${u.pct || 0}`
      : u.state === "done" ? `✅ Yayınlandı: <a href="${esc(u.url)}" target="_blank" rel="noopener">${esc(u.url)}</a>`
      : u.state === "error" ? `<span class="err">YouTube hatası: ${esc(u.error)}</span>` : "";
  });
  [...box.children].forEach(c => { if (!keys.has(c.dataset.key)) c.remove(); });
}

document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden && !$("#app").hidden) refresh(); }, 30000);
api("/api/me").then(showApp).catch(showLogin);
