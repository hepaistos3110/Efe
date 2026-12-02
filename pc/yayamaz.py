#!/usr/bin/env python3
"""Yayamaz bilgisayar modülü.

Çalıştırınca:
  1. Yayamaz uygulamasını (web/ klasörü) http://localhost:8765 adresinde açar.
  2. Uygulamadan gelen bilgisayar komutlarını (program açma, ses ayarı vb.) yerine getirir.

Yalnızca bu bilgisayardan (localhost) erişilebilir. Ek paket gerekmez (Python 3.8+).
Kullanım:  python yayamaz.py [--port 8765] [--tarayici-acma]
"""
from __future__ import annotations

import argparse
import ctypes
import datetime as dt
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SYSTEM = platform.system()  # 'Windows', 'Darwin' (macOS), 'Linux'
WEB_DIR = Path(__file__).resolve().parent.parent / "web"
HOME = Path.home()

# Program adındaki tehlikeli karakterleri reddet (komut enjeksiyonuna karşı)
SAFE_NAME = re.compile(r"^[\w\s.\-+:/çğıöşüÇĞİÖŞÜ]{1,80}$")


class KomutHatasi(Exception):
    pass


def run(cmd: list[str], check: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=20, check=check)


def which_any(*names: str) -> str | None:
    for n in names:
        p = shutil.which(n)
        if p:
            return p
    return None


def norm(s: str) -> str:
    s = s.lower().strip()
    for a, b in (("ı", "i"), ("ğ", "g"), ("ü", "u"), ("ş", "s"), ("ö", "o"), ("ç", "c"), ("i̇", "i")):
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", s)


# ---------------------------------------------------------------------------
# Program açma / kapama
# ---------------------------------------------------------------------------
# norm(ad) -> {sistem: hedef}
PROGRAMLAR = {
    "chrome": {"Windows": "chrome", "Darwin": "Google Chrome", "Linux": "google-chrome"},
    "google chrome": {"Windows": "chrome", "Darwin": "Google Chrome", "Linux": "google-chrome"},
    "edge": {"Windows": "msedge", "Darwin": "Microsoft Edge", "Linux": "microsoft-edge"},
    "firefox": {"Windows": "firefox", "Darwin": "Firefox", "Linux": "firefox"},
    "not defteri": {"Windows": "notepad", "Darwin": "TextEdit", "Linux": "gedit"},
    "notepad": {"Windows": "notepad", "Darwin": "TextEdit", "Linux": "gedit"},
    "hesap makinesi": {"Windows": "calc", "Darwin": "Calculator", "Linux": "gnome-calculator"},
    "calculator": {"Windows": "calc", "Darwin": "Calculator", "Linux": "gnome-calculator"},
    "paint": {"Windows": "mspaint"},
    "dosya gezgini": {"Windows": "explorer", "Darwin": "Finder", "Linux": "nautilus"},
    "dosyalar": {"Windows": "explorer", "Darwin": "Finder", "Linux": "nautilus"},
    "word": {"Windows": "winword", "Darwin": "Microsoft Word"},
    "excel": {"Windows": "excel", "Darwin": "Microsoft Excel"},
    "powerpoint": {"Windows": "powerpnt", "Darwin": "Microsoft PowerPoint"},
    "spotify": {"Windows": "spotify:", "Darwin": "Spotify", "Linux": "spotify"},
    "discord": {"Windows": "discord:", "Darwin": "Discord", "Linux": "discord"},
    "steam": {"Windows": "steam://open/main", "Darwin": "Steam", "Linux": "steam"},
    "whatsapp": {"Windows": "whatsapp:", "Darwin": "WhatsApp"},
    "vs code": {"Windows": "code", "Darwin": "Visual Studio Code", "Linux": "code"},
    "vscode": {"Windows": "code", "Darwin": "Visual Studio Code", "Linux": "code"},
    "visual studio code": {"Windows": "code", "Darwin": "Visual Studio Code", "Linux": "code"},
    "ayarlar": {"Windows": "ms-settings:", "Darwin": "System Settings", "Linux": "gnome-control-center"},
    "gorev yoneticisi": {"Windows": "taskmgr", "Darwin": "Activity Monitor", "Linux": "gnome-system-monitor"},
    "komut istemi": {"Windows": "cmd", "Darwin": "Terminal", "Linux": "gnome-terminal"},
    "terminal": {"Windows": "wt", "Darwin": "Terminal", "Linux": "gnome-terminal"},
    "kamera": {"Windows": "microsoft.windows.camera:", "Darwin": "Photo Booth", "Linux": "cheese"},
}

# Windows'ta kapatma için işlem adları
WIN_PROCESS = {
    "chrome": "chrome.exe", "msedge": "msedge.exe", "firefox": "firefox.exe", "notepad": "notepad.exe",
    "calc": "CalculatorApp.exe", "mspaint": "mspaint.exe", "winword": "WINWORD.EXE", "excel": "EXCEL.EXE",
    "powerpnt": "POWERPNT.EXE", "spotify:": "Spotify.exe", "discord:": "Discord.exe",
    "steam://open/main": "steam.exe", "whatsapp:": "WhatsApp.exe", "code": "Code.exe",
    "taskmgr": "Taskmgr.exe", "cmd": "cmd.exe", "wt": "WindowsTerminal.exe",
}


def _find_start_menu_shortcut(name: str) -> Path | None:
    """Windows Başlat menüsü kısayollarında isme benzeyen programı bulur."""
    roots = [
        Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs",
        Path(os.environ.get("PROGRAMDATA", "C:/ProgramData")) / "Microsoft/Windows/Start Menu/Programs",
    ]
    target = norm(name)
    best = None
    for root in roots:
        if not root.is_dir():
            continue
        for lnk in root.rglob("*.lnk"):
            stem = norm(lnk.stem)
            if stem == target:
                return lnk
            if target in stem and "uninstall" not in stem and "kaldir" not in stem:
                best = best or lnk
    return best


def program_ac(ad: str) -> dict:
    if not SAFE_NAME.match(ad or ""):
        raise KomutHatasi("Geçersiz program adı")
    hedef = PROGRAMLAR.get(norm(ad), {}).get(SYSTEM, ad)

    if SYSTEM == "Windows":
        if hedef == ad:  # bilinen listede yoksa Başlat menüsünde ara
            lnk = _find_start_menu_shortcut(ad)
            if lnk:
                os.startfile(str(lnk))  # type: ignore[attr-defined]
                return {"tamam": True, "acilan": lnk.stem}
        r = run(["cmd", "/c", "start", "", hedef])
        if r.returncode != 0:
            raise KomutHatasi(f"'{ad}' açılamadı. Program yüklü olmayabilir.")
    elif SYSTEM == "Darwin":
        r = run(["open", "-a", hedef])
        if r.returncode != 0:
            raise KomutHatasi(f"'{ad}' açılamadı: {r.stderr.strip()}")
    else:
        exe = shutil.which(hedef) or shutil.which(hedef.lower().replace(" ", "-"))
        if not exe:
            raise KomutHatasi(f"'{ad}' bulunamadı")
        subprocess.Popen([exe], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    return {"tamam": True, "acilan": ad}


def program_kapat(ad: str) -> dict:
    if not SAFE_NAME.match(ad or ""):
        raise KomutHatasi("Geçersiz program adı")
    hedef = PROGRAMLAR.get(norm(ad), {}).get(SYSTEM, ad)
    if SYSTEM == "Windows":
        proc = WIN_PROCESS.get(hedef, hedef if hedef.lower().endswith(".exe") else hedef + ".exe")
        r = run(["taskkill", "/IM", proc, "/F"])
    elif SYSTEM == "Darwin":
        r = run(["osascript", "-e", f'tell application "{hedef}" to quit'])
    else:
        r = run(["pkill", "-f", hedef])
    if r.returncode != 0:
        raise KomutHatasi(f"'{ad}' kapatılamadı (açık olmayabilir)")
    return {"tamam": True, "kapatilan": ad}


# ---------------------------------------------------------------------------
# Ses ve medya
# ---------------------------------------------------------------------------
VK = {"up": 0xAF, "down": 0xAE, "mute": 0xAD, "play": 0xB3, "next": 0xB0, "prev": 0xB1}


def _win_key(code: int, times: int = 1) -> None:
    user32 = ctypes.windll.user32  # type: ignore[attr-defined]
    for _ in range(times):
        user32.keybd_event(code, 0, 0, 0)
        user32.keybd_event(code, 0, 2, 0)
        time.sleep(0.01)


def ses_ayarla(islem: str, seviye: float | None = None) -> dict:
    adim = int(seviye) if seviye is not None and islem in ("artir", "azalt") else 10
    if SYSTEM == "Windows":
        # Windows'ta her tuş basışı sesi %2 değiştirir
        if islem == "ayarla":
            hedef = max(0, min(100, int(seviye or 0)))
            _win_key(VK["down"], 50)
            _win_key(VK["up"], round(hedef / 2))
        elif islem == "artir":
            _win_key(VK["up"], max(1, adim // 2))
        elif islem == "azalt":
            _win_key(VK["down"], max(1, adim // 2))
        elif islem in ("sessiz", "sesi_ac"):
            _win_key(VK["mute"])
    elif SYSTEM == "Darwin":
        if islem == "ayarla":
            script = f"set volume output volume {max(0, min(100, int(seviye or 0)))}"
        elif islem in ("artir", "azalt"):
            op = "+" if islem == "artir" else "-"
            script = f"set volume output volume ((output volume of (get volume settings)) {op} {adim})"
        else:
            script = f"set volume output muted {'true' if islem == 'sessiz' else 'false'}"
        run(["osascript", "-e", script], check=True)
    else:
        if shutil.which("pactl"):
            sink = "@DEFAULT_SINK@"
            cmds = {
                "ayarla": ["pactl", "set-sink-volume", sink, f"{int(seviye or 0)}%"],
                "artir": ["pactl", "set-sink-volume", sink, f"+{adim}%"],
                "azalt": ["pactl", "set-sink-volume", sink, f"-{adim}%"],
                "sessiz": ["pactl", "set-sink-mute", sink, "1"],
                "sesi_ac": ["pactl", "set-sink-mute", sink, "0"],
            }
        elif shutil.which("amixer"):
            cmds = {
                "ayarla": ["amixer", "set", "Master", f"{int(seviye or 0)}%"],
                "artir": ["amixer", "set", "Master", f"{adim}%+"],
                "azalt": ["amixer", "set", "Master", f"{adim}%-"],
                "sessiz": ["amixer", "set", "Master", "mute"],
                "sesi_ac": ["amixer", "set", "Master", "unmute"],
            }
        else:
            raise KomutHatasi("Ses ayarı için pactl veya amixer gerekli")
        run(cmds[islem], check=True)
    return {"tamam": True, "islem": islem, "seviye": seviye}


def medya_kontrol(islem: str) -> dict:
    if SYSTEM == "Windows":
        _win_key({"oynat_duraklat": VK["play"], "sonraki": VK["next"], "onceki": VK["prev"]}[islem])
    elif SYSTEM == "Darwin":
        verb = {"oynat_duraklat": "playpause", "sonraki": "next track", "onceki": "previous track"}[islem]
        for app in ("Spotify", "Music"):
            r = run(["osascript", "-e", f'if application "{app}" is running then tell application "{app}" to {verb}'])
            if r.returncode == 0:
                break
    else:
        if not shutil.which("playerctl"):
            raise KomutHatasi("Medya kontrolü için playerctl gerekli")
        run(["playerctl", {"oynat_duraklat": "play-pause", "sonraki": "next", "onceki": "previous"}[islem]], check=True)
    return {"tamam": True, "islem": islem}


# ---------------------------------------------------------------------------
# Sistem
# ---------------------------------------------------------------------------
def _gb(n: float) -> float:
    return round(n / 1024**3, 1)


def sistem_bilgisi() -> dict:
    total, used, free = shutil.disk_usage(HOME)
    bilgi: dict = {
        "isletim_sistemi": f"{platform.system()} {platform.release()}",
        "bilgisayar_adi": platform.node(),
        "islemci_cekirdek": os.cpu_count(),
        "disk_gb": {"toplam": _gb(total), "bos": _gb(free)},
    }
    try:
        import psutil  # isteğe bağlı: pip install psutil

        m = psutil.virtual_memory()
        bilgi["bellek_gb"] = {"toplam": _gb(m.total), "kullanim_yuzde": m.percent}
        bilgi["islemci_kullanim_yuzde"] = psutil.cpu_percent(interval=0.5)
        b = psutil.sensors_battery()
        if b:
            bilgi["pil"] = {"yuzde": round(b.percent), "sarjda": b.power_plugged}
    except ImportError:
        if SYSTEM == "Windows":

            class SPS(ctypes.Structure):
                _fields_ = [("ac", ctypes.c_byte), ("flag", ctypes.c_byte), ("pct", ctypes.c_byte),
                            ("r", ctypes.c_byte), ("life", ctypes.c_ulong), ("full", ctypes.c_ulong)]

            s = SPS()
            if ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(s)) and s.pct != -1:  # type: ignore[attr-defined]
                bilgi["pil"] = {"yuzde": s.pct, "sarjda": s.ac == 1}
    return bilgi


# ---------------------------------------------------------------------------
# Canlı göstergeler (arayüzdeki sistem panelleri için, ~2 sn'de bir okunur)
# ---------------------------------------------------------------------------
_cpu_prev: tuple[float, float] | None = None


def _cpu_times() -> tuple[float, float] | None:
    """(boşta, toplam) süreleri; psutil olmadan."""
    if SYSTEM == "Windows":
        FT = ctypes.c_ulonglong
        idle, kern, user = FT(), FT(), FT()
        if ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kern), ctypes.byref(user)):  # type: ignore[attr-defined]
            return float(idle.value), float(kern.value + user.value)  # çekirdek süresi boştayı içerir
        return None
    if SYSTEM == "Linux":
        try:
            vals = [float(x) for x in Path("/proc/stat").read_text().split("\n")[0].split()[1:]]
            return vals[3] + (vals[4] if len(vals) > 4 else 0), sum(vals)
        except OSError:
            return None
    return None


def _cpu_percent() -> float | None:
    global _cpu_prev
    now = _cpu_times()
    if not now:
        return None
    prev, _cpu_prev = _cpu_prev, now
    if not prev or now[1] <= prev[1]:
        return None
    return round(100 * (1 - (now[0] - prev[0]) / (now[1] - prev[1])), 1)


def _mem_percent() -> float | None:
    if SYSTEM == "Windows":

        class MS(ctypes.Structure):
            _fields_ = [("len", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [(n, ctypes.c_ulonglong) for n in
                       ("tp", "ap", "tpf", "apf", "tv", "av", "aev")]

        m = MS(); m.len = ctypes.sizeof(MS)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):  # type: ignore[attr-defined]
            return float(m.load)
        return None
    if SYSTEM == "Linux":
        try:
            info = {l.split(":")[0]: float(l.split()[1]) for l in Path("/proc/meminfo").read_text().splitlines() if ":" in l}
            return round(100 * (1 - info["MemAvailable"] / info["MemTotal"]), 1)
        except (OSError, KeyError, ValueError):
            return None
    return None


def canli_durum() -> dict:
    total, used, free = shutil.disk_usage(HOME)
    d: dict = {"disk": round(100 * (total - free) / total, 1), "cpu": None, "bellek": None, "pil": None, "sarjda": None}
    try:
        import psutil  # isteğe bağlı, varsa en doğrusu

        d["cpu"] = psutil.cpu_percent(interval=None)
        d["bellek"] = psutil.virtual_memory().percent
        b = psutil.sensors_battery()
        if b:
            d["pil"], d["sarjda"] = round(b.percent), b.power_plugged
        return d
    except ImportError:
        pass
    d["cpu"] = _cpu_percent()
    d["bellek"] = _mem_percent()
    try:
        b = sistem_bilgisi().get("pil")
        if b:
            d["pil"], d["sarjda"] = b["yuzde"], b["sarjda"]
    except Exception:  # noqa: BLE001
        pass
    return d


def _desktop() -> Path:
    for p in (HOME / "OneDrive" / "Desktop", HOME / "OneDrive" / "Masaüstü", HOME / "Desktop", HOME / "Masaüstü"):
        if p.is_dir():
            return p
    return HOME


KLASORLER = {
    "masaustu": _desktop,
    "indirilenler": lambda: HOME / "Downloads",
    "belgeler": lambda: HOME / "Documents",
    "resimler": lambda: HOME / "Pictures",
    "muzik": lambda: HOME / "Music",
    "videolar": lambda: HOME / "Videos" if SYSTEM == "Windows" else HOME / "Movies" if SYSTEM == "Darwin" else HOME / "Videos",
    "ana_klasor": lambda: HOME,
}


def _open_path(p: Path) -> None:
    if SYSTEM == "Windows":
        os.startfile(str(p))  # type: ignore[attr-defined]
    elif SYSTEM == "Darwin":
        run(["open", str(p)])
    else:
        subprocess.Popen(["xdg-open", str(p)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def klasor_ac(klasor: str) -> dict:
    if klasor not in KLASORLER:
        raise KomutHatasi("Bilinmeyen klasör")
    p = KLASORLER[klasor]()
    if not p.is_dir():
        raise KomutHatasi(f"Klasör bulunamadı: {p}")
    _open_path(p)
    return {"tamam": True, "klasor": str(p)}


def ekran_goruntusu_al() -> dict:
    folder = KLASORLER["resimler"]()
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"Yayamaz_{dt.datetime.now():%Y-%m-%d_%H-%M-%S}.png"
    if SYSTEM == "Windows":
        ps = (
            "Add-Type -AssemblyName System.Windows.Forms,System.Drawing;"
            "$b=[System.Windows.Forms.SystemInformation]::VirtualScreen;"
            "$i=New-Object System.Drawing.Bitmap $b.Width,$b.Height;"
            "$g=[System.Drawing.Graphics]::FromImage($i);"
            "$g.CopyFromScreen($b.Left,$b.Top,0,0,$i.Size);"
            f"$i.Save('{path}')"
        )
        run(["powershell", "-NoProfile", "-Command", ps], check=True)
    elif SYSTEM == "Darwin":
        run(["screencapture", "-x", str(path)], check=True)
    else:
        tool = which_any("gnome-screenshot", "scrot", "import")
        if not tool:
            raise KomutHatasi("Ekran görüntüsü için gnome-screenshot veya scrot gerekli")
        args = {"gnome-screenshot": ["-f", str(path)], "scrot": [str(path)], "import": ["-window", "root", str(path)]}
        run([tool, *args[Path(tool).name]], check=True)
    return {"tamam": True, "dosya": str(path)}


def dosya_olustur(ad: str, icerik: str) -> dict:
    ad = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", ad).strip() or "not.txt"
    if "." not in ad:
        ad += ".txt"
    path = _desktop() / ad
    if path.exists():
        path = path.with_stem(f"{path.stem}_{dt.datetime.now():%H%M%S}")
    path.write_text(icerik, encoding="utf-8")
    return {"tamam": True, "dosya": str(path)}


def bilgisayari_kilitle() -> dict:
    if SYSTEM == "Windows":
        ctypes.windll.user32.LockWorkStation()  # type: ignore[attr-defined]
    elif SYSTEM == "Darwin":
        run(["pmset", "displaysleepnow"])
    else:
        run(["loginctl", "lock-session"])
    return {"tamam": True}


def bilgisayari_kapat(onaylandi: bool = False, yeniden_baslat: bool = False) -> dict:
    if not onaylandi:
        raise KomutHatasi("Kullanıcı onayı olmadan kapatılmaz. Önce kullanıcıya sor.")
    if SYSTEM == "Windows":
        run(["shutdown", "/r" if yeniden_baslat else "/s", "/t", "15"])
    elif SYSTEM == "Darwin":
        run(["osascript", "-e", f'tell app "System Events" to {"restart" if yeniden_baslat else "shut down"}'])
    else:
        run(["systemctl", "reboot" if yeniden_baslat else "poweroff"])
    return {"tamam": True, "not": "15 saniye içinde kapanıyor" if SYSTEM == "Windows" else "kapanıyor"}


def web_ac(url: str) -> dict:
    if not re.match(r"^https?://", url or ""):
        raise KomutHatasi("Geçersiz adres")
    webbrowser.open(url)
    return {"tamam": True, "acildi": url}


KOMUTLAR = {
    "web_ac": web_ac,
    "program_ac": program_ac,
    "program_kapat": program_kapat,
    "ses_ayarla": ses_ayarla,
    "medya_kontrol": medya_kontrol,
    "sistem_bilgisi": sistem_bilgisi,
    "klasor_ac": klasor_ac,
    "ekran_goruntusu_al": ekran_goruntusu_al,
    "dosya_olustur": dosya_olustur,
    "bilgisayari_kilitle": bilgisayari_kilitle,
    "bilgisayari_kapat": bilgisayari_kapat,
}


# ---------------------------------------------------------------------------
# HTTP sunucusu
# ---------------------------------------------------------------------------
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB_DIR), **kw)

    def log_message(self, fmt, *args):  # sessiz statik dosya logu
        if self.path.startswith("/api/") and not self.path.startswith("/api/canli"):
            sys.stderr.write("  " + (fmt % args) + "\n")

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _api_allowed(self) -> bool:
        # Başka sitelerin bu sunucuya komut göndermesini engelle:
        #  - Host başlığı localhost olmalı (DNS rebinding'e karşı)
        #  - Özel X-George başlığı olmalı (tarayıcı bunu başka sitelerden ön onaysız göndermez)
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("localhost", "127.0.0.1") and self.headers.get("X-George") == "1"

    def _json(self, code: int, data: dict) -> None:
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/api/"):
            if not self._api_allowed():
                return self._json(403, {"hata": "izin yok"})
            if self.path == "/api/durum":
                return self._json(200, {"george": True, "platform": SYSTEM, "komutlar": list(KOMUTLAR)})
            if self.path == "/api/canli":
                return self._json(200, canli_durum())
            return self._json(404, {"hata": "yok"})
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/komut" or not self._api_allowed():
            return self._json(403, {"hata": "izin yok"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            req = json.loads(self.rfile.read(min(n, 100_000)) or b"{}")
            ad, args = req.get("ad"), req.get("args") or {}
            if ad not in KOMUTLAR:
                return self._json(200, {"hata": f"Bilinmeyen komut: {ad}"})
            print(f"⚡ {ad} {json.dumps(args, ensure_ascii=False)}")
            return self._json(200, KOMUTLAR[ad](**args))
        except KomutHatasi as e:
            return self._json(200, {"hata": str(e)})
        except TypeError as e:
            return self._json(200, {"hata": f"Hatalı parametre: {e}"})
        except Exception as e:  # noqa: BLE001
            return self._json(200, {"hata": f"{type(e).__name__}: {e}"})


def main() -> None:
    ap = argparse.ArgumentParser(description="Yayamaz bilgisayar modülü")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--tarayici-acma", action="store_true", help="Başlangıçta tarayıcıyı açma")
    a = ap.parse_args()

    if not WEB_DIR.is_dir():
        sys.exit(f"web klasörü bulunamadı: {WEB_DIR}")

    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    url = f"http://localhost:{a.port}"
    print(f"Yayamaz hazır: {url}  ({SYSTEM})")
    print("Kapatmak için Ctrl+C")
    if not a.tarayici_acma:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nGörüşürüz efendim.")


if __name__ == "__main__":
    main()
