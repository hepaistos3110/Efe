"""Arka plan işçisi: sıradaki işi alır ve Claude Code'u (claude -p) depoda çalıştırır.

Aynı anda tek iş çalışır. PC yeniden başlarsa yarım kalan iş, aynı Claude
oturumu kaldığı yerden sürdürülerek (--resume) yeniden başlar.
"""
from __future__ import annotations

import json
import os
import shlex
import shutil
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

import store

PROMPT_TMPL = (Path(__file__).parent / "prompt.md").read_text("utf-8")
IS_WIN = os.name == "nt"


def claude_cmd() -> list[str] | None:
    override = os.environ.get("PANEL_CLAUDE_CMD")
    if override:
        return shlex.split(override)
    exe = shutil.which("claude")
    if not exe and IS_WIN:
        cand = Path.home() / ".local" / "bin" / "claude.exe"
        exe = str(cand) if cand.exists() else None
    return [exe] if exe else None


class Worker:
    def __init__(self) -> None:
        self.proc: subprocess.Popen | None = None
        self.current: str | None = None
        self._cancel = False
        self._wake = threading.Event()

    # --- dışarıdan çağrılanlar -------------------------------------------
    def start(self) -> None:
        # Yarıda kalmış işleri yeniden sıraya al
        for j in store.all_jobs():
            if j["state"] == "running":
                _kill_orphan(j.get("pid"))
                store.update(j["id"], state="queued", resume=True)
                store.add_log(j["id"], "Panel yeniden başladı; iş kaldığı yerden sürdürülecek.", "warn")
            elif j["state"] == "uploading":
                store.update(j["id"], state="failed", detail="Yükleme yarıda kaldı")
        threading.Thread(target=self._loop, daemon=True).start()

    def kick(self) -> None:
        self._wake.set()

    def cancel(self, job_id: str) -> None:
        j = store.load(job_id)
        if not j:
            return
        if self.current == job_id and self.proc:
            self._cancel = True
            self._kill()
        elif j["state"] == "queued":
            store.update(job_id, state="failed", detail="İptal edildi")

    # --- iç işleyiş --------------------------------------------------------
    def _kill(self) -> None:
        p = self.proc
        if not p or p.poll() is not None:
            return
        if IS_WIN:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        else:
            try:
                os.killpg(p.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass

    def _next(self) -> dict | None:
        q = [j for j in store.all_jobs() if j["state"] == "queued"]
        q.sort(key=lambda j: j.get("queued_at", j["created"]))
        return q[0] if q else None

    def _loop(self) -> None:
        while True:
            job = self._next()
            if not job:
                self._wake.wait(5)
                self._wake.clear()
                continue
            try:
                self._run(job)
            except Exception as e:  # işçi asla ölmesin
                store.update(job["id"], state="failed", detail=f"Hata: {e}")
                store.add_log(job["id"], f"İşçi hatası: {e!r}", "err")
            finally:
                self.proc = None
                self.current = None

    def _prompt(self, job: dict) -> str:
        d = store.job_dir(job["id"])
        inputs = ", ".join(str(p) for p in sorted((d / "input").iterdir())) or "(yok)"
        if job.get("pending_feedback"):
            return (
                "Kullanıcı panelde ürettiğin videoları izledi ve şu değişikliği istedi:\n\n"
                f"{job['pending_feedback']}\n\n"
                f"Bunu uygula. Güncel videolar yine {d / 'output'} klasöründe .mp4 olarak dursun, "
                "yanlarında güncel .json meta verileri olsun. İstenmeyen eski sürümleri sil. "
                f"İlerleme bildirmeye devam et: {sys.executable} panel/progress.py {job['id']} <aşama> <yüzde> \"<not>\""
            )
        return PROMPT_TMPL.format(
            job_id=job["id"],
            inputs=inputs,
            note=job.get("note") or "(not yok, en iyisine sen karar ver)",
            fmt={"shorts": "Dikey 9:16 YouTube Shorts (60 sn altı)",
                 "yatay": "Yatay 16:9 YouTube videosu"}.get(job.get("format"), "En uygununa sen karar ver"),
            count=job.get("count", 1),
            out_dir=d / "output",
            python=f'"{sys.executable}"',
        )

    def _run(self, job: dict) -> None:
        jid = job["id"]
        cmd = claude_cmd()
        if not cmd:
            store.update(jid, state="failed", detail="Claude Code bulunamadı. Panel-Kur.bat'ı çalıştır.")
            return
        resume_sid = job.get("session_id") if (job.get("resume") or job.get("pending_feedback")) else None
        prompt = self._prompt(job)
        if job.get("resume") and not job.get("pending_feedback"):
            prompt = ("Bilgisayar yeniden başladı ve iş yarıda kaldı. Kaldığın yerden devam et; "
                      "zaten üretilmiş dosyaları yeniden üretme. İlerleme bildirmeye devam et.")
        args = cmd + ["-p", "--output-format", "stream-json", "--verbose",
                      "--dangerously-skip-permissions"]
        if resume_sid:
            args += ["--resume", resume_sid]

        self.current, self._cancel = jid, False
        stage = job["stage"] if job["stage"] not in ("sirada", "onay") else "analiz"
        store.update(jid, state="running", stage=stage, resume=False, started_at=time.time(),
                     detail="Claude çalışıyor…")
        store.add_log(jid, "Claude Code başlatıldı." if not resume_sid else "Claude oturumu sürdürülüyor.", "stage")

        env = dict(os.environ, PYTHONIOENCODING="utf-8", PANEL_JOB_ID=jid)
        kw = {}
        if IS_WIN:
            kw["creationflags"] = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP
        else:
            kw["start_new_session"] = True
        self.proc = subprocess.Popen(
            args, cwd=store.ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", env=env, **kw)
        store.update(jid, pid=self.proc.pid)
        try:
            self.proc.stdin.write(prompt)
            self.proc.stdin.close()
        except OSError:
            pass

        result = None
        for line in self.proc.stdout:
            line = line.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                store.add_log(jid, line, "raw")
                continue
            result = self._event(jid, ev) or result
        self.proc.wait()

        if self._cancel:
            store.update(jid, state="failed", detail="İptal edildi", pending_feedback=None)
            store.add_log(jid, "Kullanıcı işi iptal etti.", "warn")
            return
        outs = store.outputs(jid)
        ok = result is not None and not result.get("is_error") and outs
        if ok:
            store.update(jid, state="review", stage="onay", percent=100, pending_feedback=None,
                         detail=f"{len(outs)} video hazır. İzle ve onayla.")
            store.add_log(jid, (result.get("result") or "Bitti.")[:600], "done")
        else:
            why = "Claude çıktı üretmedi" if not outs else "Claude hata verdi"
            if result and result.get("result"):
                why += ": " + str(result["result"])[:200]
            store.update(jid, state="failed", detail=why, pending_feedback=None)
            store.add_log(jid, why, "err")

    def _event(self, jid: str, ev: dict) -> dict | None:
        t = ev.get("type")
        if t == "system" and ev.get("subtype") == "init" and ev.get("session_id"):
            store.update(jid, session_id=ev["session_id"])
        elif t == "assistant":
            for c in (ev.get("message") or {}).get("content") or []:
                if c.get("type") == "text" and c.get("text", "").strip():
                    store.add_log(jid, c["text"].strip(), "say")
                elif c.get("type") == "tool_use":
                    store.add_log(jid, _describe_tool(c.get("name", ""), c.get("input") or {}), "tool")
        elif t == "result":
            j = store.load(jid) or {}
            store.update(jid, cost_usd=round(j.get("cost_usd", 0) + float(ev.get("total_cost_usd") or 0), 4))
            return ev
        return None


def _kill_orphan(pid) -> None:
    """Panel çökünce geride kalmış Claude sürecini durdur (yalnızca gerçekten claude ise)."""
    if not pid:
        return
    try:
        if IS_WIN:
            r = subprocess.run(["tasklist", "/FI", f"PID eq {int(pid)}", "/FO", "CSV", "/NH"],
                               capture_output=True, text=True, errors="replace")
            if any(n in r.stdout.lower() for n in ("claude", "node.exe")):
                subprocess.run(["taskkill", "/T", "/F", "/PID", str(int(pid))], capture_output=True)
        else:
            cmd = Path(f"/proc/{int(pid)}/cmdline").read_bytes().decode(errors="replace")
            if "claude" in cmd.lower():
                os.killpg(int(pid), signal.SIGTERM)
    except (OSError, ValueError):
        pass


def _describe_tool(name: str, inp: dict) -> str:
    if name == "Bash":
        cmd = str(inp.get("command", ""))
        if "progress.py" in cmd:
            return "İlerleme güncellendi"
        return "Komut: " + (inp.get("description") or cmd)[:200]
    if name in ("Read", "Write", "Edit"):
        p = str(inp.get("file_path", ""))
        verb = {"Read": "Okuyor", "Write": "Yazıyor", "Edit": "Düzenliyor"}[name]
        return f"{verb}: {Path(p).name}"
    if name in ("Glob", "Grep"):
        return f"Arıyor: {inp.get('pattern', '')}"[:200]
    return f"Araç: {name}"
