"""YouTube'a yükleme (YouTube Data API v3, OAuth).

Tek seferlik bağlantı: PC'de `Panel-YouTube-Bagla.bat` çalıştırılır, tarayıcı açılır,
kanal sahibi izin verir. Belirteç panel_data/youtube_token.json içinde saklanır.
"""
from __future__ import annotations

import json
import threading
from pathlib import Path

import store

SCOPES = ["https://www.googleapis.com/auth/youtube.upload",
          "https://www.googleapis.com/auth/youtube.readonly"]
CLIENT = store.DATA / "client_secret.json"
TOKEN = store.DATA / "youtube_token.json"


def _creds():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    if not TOKEN.exists():
        return None
    creds = Credentials.from_authorized_user_file(str(TOKEN), SCOPES)
    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN.write_text(creds.to_json(), "utf-8")
    return creds if creds and creds.valid else None


def connect_interactive() -> str:
    """PC'de tarayıcı açarak kanalı bağlar. Kanal adını döndürür."""
    from google_auth_oauthlib.flow import InstalledAppFlow
    if not CLIENT.exists():
        raise SystemExit(f"Önce Google Cloud'dan indirdiğin OAuth dosyasını şuraya koy:\n  {CLIENT}")
    flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT), SCOPES)
    creds = flow.run_local_server(port=0, prompt="consent")
    TOKEN.write_text(creds.to_json(), "utf-8")
    return status().get("channel", "?")


def status() -> dict:
    try:
        creds = _creds()
    except Exception as e:
        return {"connected": False, "error": str(e)}
    if not creds:
        return {"connected": False, "has_client": CLIENT.exists()}
    try:
        from googleapiclient.discovery import build
        yt = build("youtube", "v3", credentials=creds, cache_discovery=False)
        r = yt.channels().list(part="snippet", mine=True).execute()
        name = r["items"][0]["snippet"]["title"] if r.get("items") else "?"
        return {"connected": True, "channel": name}
    except Exception as e:
        return {"connected": True, "channel": "?", "error": str(e)[:200]}


def _set(job_id: str, fname: str, **kw) -> None:
    j = store.load(job_id)
    if not j:
        return
    j.setdefault("uploads", {}).setdefault(fname, {}).update(kw)
    store.save(j)


def upload_async(job_id: str, fname: str, privacy: str, overrides: dict) -> None:
    _set(job_id, fname, state="uploading", pct=0, error=None)
    threading.Thread(target=_upload, args=(job_id, fname, privacy, overrides), daemon=True).start()


def _upload(job_id: str, fname: str, privacy: str, overrides: dict) -> None:
    try:
        from googleapiclient.discovery import build
        from googleapiclient.http import MediaFileUpload
        creds = _creds()
        if not creds:
            raise RuntimeError("YouTube bağlı değil. PC'de Panel-YouTube-Bagla.bat'ı çalıştır.")
        out = store.job_dir(job_id) / "output"
        video = out / fname
        meta = {}
        mf = video.with_suffix(".json")
        if mf.exists():
            meta = json.loads(mf.read_text("utf-8"))
        meta.update({k: v for k, v in overrides.items() if v})
        title = (meta.get("title") or video.stem)[:100]
        desc = (meta.get("description") or "")[:4900]
        tags = meta.get("tags") or []
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
        if meta.get("shorts") and "#shorts" not in (title + desc).lower():
            desc = (desc + "\n\n#Shorts").strip()
        body = {
            "snippet": {"title": title, "description": desc, "tags": tags[:30], "categoryId": "22"},
            "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False,
                       "containsSyntheticMedia": True},
        }
        yt = build("youtube", "v3", credentials=creds, cache_discovery=False)
        req = yt.videos().insert(part="snippet,status", body=body,
                                 media_body=MediaFileUpload(str(video), chunksize=8 * 1024 * 1024,
                                                            resumable=True, mimetype="video/mp4"))
        resp = None
        while resp is None:
            st, resp = req.next_chunk()
            if st:
                _set(job_id, fname, pct=int(st.progress() * 100))
        url = f"https://youtu.be/{resp['id']}"
        _set(job_id, fname, state="done", pct=100, url=url, privacy=privacy)
        store.add_log(job_id, f"YouTube'a yüklendi: {fname} → {url}", "done")
    except Exception as e:
        _set(job_id, fname, state="error", error=str(e)[:300])
        store.add_log(job_id, f"YouTube yükleme hatası ({fname}): {e}", "err")
