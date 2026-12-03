"""PC'de çalıştır: YouTube kanalını panele bağlar."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import youtube  # noqa: E402

if __name__ == "__main__":
    print("Tarayıcı açılıyor. Videoların yükleneceği Google hesabını ve kanalı seç...")
    print("Bağlandı:", youtube.connect_interactive())
