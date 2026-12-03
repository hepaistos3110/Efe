"""İş (job) kayıtları: her iş panel_data/jobs/<id>/ altında job.json olarak durur.

Sunucu ya da PC yeniden başlasa bile her şey diskte kalır.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # OpenMontage deposu
DATA = Path(os.environ.get("PANEL_DATA", ROOT / "panel_data"))
JOBS = DATA / "jobs"
JOBS.mkdir(parents=True, exist_ok=True)

_lock = threading.RLock()
_ID_RE = re.compile(r"^[a-f0-9]{12}$")

# Panelde gösterilen aşamalar (sırayla)
STAGES = [
    ("sirada", "Sırada"),
    ("analiz", "Video izleniyor"),
    ("fikir", "Fikir ve senaryo"),
    ("uretim", "Görsel ve ses üretimi"),
    ("kurgu", "Kurgu ve render"),
    ("kontrol", "Kalite kontrol"),
    ("onay", "Onayını bekliyor"),
]
STAGE_KEYS = [k for k, _ in STAGES]


def valid_id(job_id: str) -> bool:
    return bool(_ID_RE.match(job_id or ""))


def job_dir(job_id: str) -> Path:
    if not valid_id(job_id):
        raise ValueError("geçersiz iş kimliği")
    return JOBS / job_id


def _path(job_id: str) -> Path:
    return job_dir(job_id) / "job.json"


def new_job(title: str, note: str, fmt: str, count: int) -> dict:
    job_id = secrets.token_hex(6)
    d = job_dir(job_id)
    (d / "input").mkdir(parents=True)
    (d / "output").mkdir()
    job = {
        "id": job_id,
        "title": title or "Yeni iş",
        "note": note,
        "format": fmt,
        "count": count,
        "created": time.time(),
        "updated": time.time(),
        "state": "uploading",      # uploading → queued → running → review | failed
        "stage": "sirada",
        "percent": 0,
        "detail": "",
        "session_id": None,
        "feedback": [],            # kullanıcının değişiklik istekleri
        "log": [],
        "cost_usd": 0.0,
        "uploads": {},             # çıktı dosyası → YouTube durumu
    }
    save(job)
    return job


def load(job_id: str) -> dict | None:
    with _lock:
        try:
            return json.loads(_path(job_id).read_text("utf-8"))
        except (FileNotFoundError, ValueError, json.JSONDecodeError):
            return None


def save(job: dict) -> None:
    with _lock:
        job["updated"] = time.time()
        p = _path(job["id"])
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(job, ensure_ascii=False, indent=1), "utf-8")
        os.replace(tmp, p)


def update(job_id: str, **fields) -> dict | None:
    with _lock:
        job = load(job_id)
        if job is None:
            return None
        job.update(fields)
        save(job)
        return job


def add_log(job_id: str, text: str, kind: str = "info") -> None:
    with _lock:
        job = load(job_id)
        if job is None:
            return
        job["log"].append({"t": time.time(), "k": kind, "m": text[:600]})
        job["log"] = job["log"][-300:]
        save(job)


def all_jobs() -> list[dict]:
    out = []
    for p in JOBS.iterdir():
        if p.is_dir() and valid_id(p.name):
            j = load(p.name)
            if j:
                out.append(j)
    out.sort(key=lambda j: j["created"], reverse=True)
    return out


def outputs(job_id: str) -> list[dict]:
    """Çıktı klasöründeki videolar ve yanlarındaki .json meta verileri."""
    d = job_dir(job_id) / "output"
    res = []
    for f in sorted(d.glob("*.mp4")):
        meta = {}
        mf = f.with_suffix(".json")
        if mf.exists():
            try:
                meta = json.loads(mf.read_text("utf-8"))
            except (ValueError, json.JSONDecodeError):
                meta = {}
        res.append({"file": f.name, "size": f.stat().st_size, "meta": meta})
    return res


def latest_change() -> float:
    m = 0.0
    for p in JOBS.glob("*/job.json"):
        try:
            m = max(m, p.stat().st_mtime)
        except FileNotFoundError:
            pass
    return m
