"""George Video Paneli: şifreli web paneli (FastAPI).

Çalıştırma:   python panel/server.py              (http://localhost:8765)
Şifre koyma:  python panel/server.py --sifre
"""
import argparse
import asyncio
import getpass
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import store  # noqa: E402

CONFIG = store.DATA / "config.json"
STATIC = Path(__file__).parent / "static"
PORT = int(os.environ.get("PANEL_PORT", "8765"))
SESSION_DAYS = 30
MAX_UPLOAD = 8 * 1024**3
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".3gp"}


# ---------------------------------------------------------------- yapılandırma
def load_config() -> dict:
    try:
        return json.loads(CONFIG.read_text("utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def set_password(pw: str) -> None:
    cfg = load_config()
    salt = secrets.token_hex(16)
    cfg.update(salt=salt, hash=_hash(pw, salt), secret=secrets.token_hex(32))  # eski oturumlar düşer
    CONFIG.write_text(json.dumps(cfg, indent=1), "utf-8")


def _hash(pw: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), 300_000).hex()


def check_password(pw: str) -> bool:
    cfg = load_config()
    return bool(cfg.get("hash")) and hmac.compare_digest(_hash(pw, cfg["salt"]), cfg["hash"])


def make_token() -> str:
    exp = str(int(time.time()) + SESSION_DAYS * 86400)
    sig = hmac.new(load_config()["secret"].encode(), exp.encode(), "sha256").hexdigest()
    return f"{exp}.{sig}"


def token_ok(tok: str | None) -> bool:
    if not tok or "." not in tok:
        return False
    exp, sig = tok.split(".", 1)
    secret = load_config().get("secret")
    if not secret or not exp.isdigit() or int(exp) < time.time():
        return False
    good = hmac.new(secret.encode(), exp.encode(), "sha256").hexdigest()
    return hmac.compare_digest(sig, good)


# ---------------------------------------------------------------- uygulama
def create_app():
    from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
    from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

    import youtube
    from worker import Worker

    from contextlib import asynccontextmanager

    worker = Worker()

    @asynccontextmanager
    async def lifespan(_app):
        worker.start()
        yield

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    fails: dict[str, list[float]] = {}
    yt_cache = {"t": 0.0, "v": None}

    def client_ip(req: Request) -> str:
        xff = req.headers.get("x-forwarded-for", "")
        return xff.split(",")[0].strip() or (req.client.host if req.client else "?")

    PUBLIC = {"/", "/api/login", "/app.js", "/style.css", "/favicon.svg"}

    @app.middleware("http")
    async def auth(req: Request, call_next):
        if req.url.path not in PUBLIC and not token_ok(req.cookies.get("panel")):
            return JSONResponse({"error": "giriş gerekli"}, status_code=401)
        resp = await call_next(req)
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "no-referrer"
        return resp

    # --- statik
    @app.get("/")
    def index():
        return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-store"})

    @app.get("/{name}.{ext}")
    def static(name: str, ext: str):
        f = STATIC / f"{name}.{ext}"
        if ext not in ("js", "css", "svg") or not f.is_file():
            raise HTTPException(404)
        return FileResponse(f, headers={"Cache-Control": "no-cache"})

    # --- giriş
    @app.post("/api/login")
    async def login(req: Request):
        ip = client_ip(req)
        now = time.time()
        recent = [t for t in fails.get(ip, []) if now - t < 900]
        if len(recent) >= 6:
            raise HTTPException(429, "Çok fazla hatalı deneme. 15 dakika sonra tekrar dene.")
        body = await req.json()
        if not check_password(str(body.get("password", ""))):
            recent.append(now)
            fails[ip] = recent
            await asyncio.sleep(1)
            raise HTTPException(401, "Şifre yanlış")
        fails.pop(ip, None)
        resp = JSONResponse({"ok": True})
        https = req.headers.get("x-forwarded-proto") == "https" or req.url.scheme == "https" \
            or req.url.hostname.endswith(".ts.net")
        resp.set_cookie("panel", make_token(), max_age=SESSION_DAYS * 86400, httponly=True,
                        samesite="strict", secure=https)
        return resp

    @app.post("/api/logout")
    def logout():
        r = JSONResponse({"ok": True})
        r.delete_cookie("panel")
        return r

    @app.get("/api/me")
    def me():
        return {"ok": True}

    # --- işler
    def view(j: dict, full: bool = False) -> dict:
        v = {k: j.get(k) for k in ("id", "title", "note", "format", "count", "created", "updated",
                                   "state", "stage", "percent", "detail", "cost_usd", "uploads",
                                   "started_at", "feedback")}
        v["outputs"] = store.outputs(j["id"]) if j["state"] in ("review", "failed", "running") else []
        v["inputs"] = [p.name for p in sorted((store.job_dir(j["id"]) / "input").iterdir())]
        v["log"] = j["log"] if full else j["log"][-6:]
        return v

    def get(job_id: str) -> dict:
        if not store.valid_id(job_id):
            raise HTTPException(404)
        j = store.load(job_id)
        if not j:
            raise HTTPException(404)
        return j

    @app.get("/api/jobs")
    def jobs():
        return {"jobs": [view(j) for j in store.all_jobs()], "stages": store.STAGES,
                "busy": worker.current}

    @app.get("/api/jobs/{job_id}")
    def job(job_id: str):
        return view(get(job_id), full=True)

    @app.post("/api/jobs")
    async def create(files: list[UploadFile] = File(...), note: str = Form(""),
                     title: str = Form(""), format: str = Form("shorts"), count: int = Form(1)):
        if not files:
            raise HTTPException(400, "Video seç")
        j = store.new_job(title.strip()[:80] or Path(files[0].filename or "video").stem[:80],
                          note.strip()[:4000], format if format in ("shorts", "yatay", "oto") else "oto",
                          max(1, min(5, count)))
        d = store.job_dir(j["id"]) / "input"
        total = 0
        try:
            for i, f in enumerate(files):
                ext = Path(f.filename or "").suffix.lower()
                if ext not in VIDEO_EXT:
                    raise HTTPException(400, f"Desteklenmeyen dosya: {f.filename}")
                safe = re.sub(r"[^\w.\-]+", "_", Path(f.filename).stem)[:60] or "video"
                with open(d / f"{i + 1:02d}_{safe}{ext}", "wb") as out:
                    while chunk := await f.read(4 * 1024 * 1024):
                        total += len(chunk)
                        if total > MAX_UPLOAD:
                            raise HTTPException(413, "Dosya çok büyük (en fazla 8 GB)")
                        out.write(chunk)
        except HTTPException:
            shutil.rmtree(store.job_dir(j["id"]), ignore_errors=True)
            raise
        store.update(j["id"], state="queued", queued_at=time.time(), detail="Sırada bekliyor")
        store.add_log(j["id"], f"{len(files)} video yüklendi ({total / 1e6:.1f} MB).", "stage")
        worker.kick()
        return {"id": j["id"]}

    @app.post("/api/jobs/{job_id}/cancel")
    def cancel(job_id: str):
        get(job_id)
        worker.cancel(job_id)
        return {"ok": True}

    @app.post("/api/jobs/{job_id}/retry")
    def retry(job_id: str):
        j = get(job_id)
        if j["state"] not in ("failed",):
            raise HTTPException(400, "Sadece başarısız işler yeniden denenebilir")
        store.update(job_id, state="queued", queued_at=time.time(), resume=bool(j.get("session_id")),
                     detail="Yeniden sıraya alındı")
        worker.kick()
        return {"ok": True}

    @app.post("/api/jobs/{job_id}/feedback")
    async def feedback(job_id: str, req: Request):
        j = get(job_id)
        text = str((await req.json()).get("text", "")).strip()[:4000]
        if not text:
            raise HTTPException(400, "Ne değişsin, yaz")
        if j["state"] not in ("review", "failed") or not j.get("session_id"):
            raise HTTPException(400, "Bu iş şu an değişiklik alamaz")
        fb = j.get("feedback", []) + [{"t": time.time(), "text": text}]
        store.update(job_id, state="queued", queued_at=time.time(), pending_feedback=text,
                     feedback=fb, stage="kurgu", percent=50, detail="Değişiklik isteği sırada")
        store.add_log(job_id, f"Değişiklik istendi: {text}", "user")
        worker.kick()
        return {"ok": True}

    @app.delete("/api/jobs/{job_id}")
    def delete(job_id: str):
        j = get(job_id)
        if worker.current == job_id:
            raise HTTPException(400, "Çalışan işi önce iptal et")
        if any(u.get("state") == "uploading" for u in j.get("uploads", {}).values()):
            raise HTTPException(400, "YouTube yüklemesi sürüyor")
        shutil.rmtree(store.job_dir(job_id), ignore_errors=True)
        return {"ok": True}

    def out_file(job_id: str, fname: str) -> Path:
        get(job_id)
        names = {o["file"] for o in store.outputs(job_id)}
        if fname not in names:
            raise HTTPException(404)
        return store.job_dir(job_id) / "output" / fname

    @app.get("/api/jobs/{job_id}/out/{fname}")
    def video(job_id: str, fname: str, dl: int = 0):
        f = out_file(job_id, fname)
        return FileResponse(f, media_type="video/mp4",
                            filename=fname if dl else None,
                            content_disposition_type="attachment" if dl else "inline")

    @app.post("/api/jobs/{job_id}/out/{fname}/youtube")
    async def to_youtube(job_id: str, fname: str, req: Request):
        out_file(job_id, fname)
        body = await req.json()
        privacy = body.get("privacy") if body.get("privacy") in ("public", "unlisted", "private") else "private"
        j = store.load(job_id)
        cur = (j.get("uploads") or {}).get(fname, {})
        if cur.get("state") in ("uploading", "done"):
            raise HTTPException(400, "Bu video zaten yüklendi ya da yükleniyor")
        overrides = {k: body.get(k) for k in ("title", "description", "tags")}
        youtube.upload_async(job_id, fname, privacy, overrides)
        store.add_log(job_id, f"Onaylandı, YouTube'a yükleniyor: {fname} ({privacy})", "user")
        return {"ok": True}

    @app.get("/api/youtube")
    def yt_status(refresh: int = 0):
        if refresh or time.time() - yt_cache["t"] > 300 or yt_cache["v"] is None:
            yt_cache["v"] = youtube.status()
            yt_cache["t"] = time.time()
        return yt_cache["v"]

    # --- canlı güncellemeler (Server-Sent Events)
    @app.get("/api/events")
    async def events(req: Request):
        async def gen():
            last, beat = -1.0, 0.0
            while not await req.is_disconnected():
                m = store.latest_change()
                if m != last:
                    last = m
                    yield f"data: {m}\n\n"
                elif time.time() - beat > 20:
                    beat = time.time()
                    yield ": ping\n\n"
                await asyncio.sleep(1)
        return StreamingResponse(gen(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    return app


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sifre", action="store_true", help="Panel şifresini ayarla")
    ap.add_argument("--sifre-var-mi", action="store_true")
    args = ap.parse_args()
    if args.sifre_var_mi:
        raise SystemExit(0 if load_config().get("hash") else 1)
    if args.sifre:
        while True:
            a = getpass.getpass("Yeni panel şifresi (en az 8 karakter): ")
            if len(a) < 8:
                print("Çok kısa.")
                continue
            if getpass.getpass("Tekrar: ") != a:
                print("Eşleşmedi.")
                continue
            set_password(a)
            print("Şifre kaydedildi.")
            return
    if not load_config().get("hash"):
        raise SystemExit("Önce şifre koy: python panel/server.py --sifre")
    import uvicorn
    uvicorn.run(create_app(), host=os.environ.get("PANEL_HOST", "127.0.0.1"), port=PORT,
                log_level="warning", proxy_headers=True, forwarded_allow_ips="127.0.0.1")


if __name__ == "__main__":
    main()
