"""Panel bekçisi: sunucuyu başlatır, çökerse 5 sn sonra yeniden başlatır.

Windows'ta oturum açılınca Görev Zamanlayıcı bunu gizli pencerede çalıştırır.
"""
import socket
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import store  # noqa: E402

LOG = store.DATA / "panel.log"


def port_busy(port: int = 8765) -> bool:
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def main() -> None:
    if port_busy():
        return  # zaten çalışıyor
    py = sys.executable
    if py.lower().endswith("pythonw.exe"):
        py = py[:-len("pythonw.exe")] + "python.exe"
    while True:
        with open(LOG, "a", encoding="utf-8") as log:
            log.write(f"\n=== {time.strftime('%Y-%m-%d %H:%M:%S')} panel başlıyor ===\n")
            log.flush()
            kw = {"creationflags": 0x08000000} if sys.platform == "win32" else {}  # CREATE_NO_WINDOW
            code = subprocess.call([py, str(HERE / "server.py")], cwd=HERE.parent,
                                   stdout=log, stderr=subprocess.STDOUT, **kw)
            log.write(f"=== panel kapandı (kod {code}), 5 sn sonra yeniden başlıyor ===\n")
        if LOG.stat().st_size > 5_000_000:
            LOG.replace(LOG.with_suffix(".old.log"))
        time.sleep(5)


if __name__ == "__main__":
    main()
