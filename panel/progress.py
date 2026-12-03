"""Claude'un üretim sırasında panele ilerleme bildirmesi için küçük komut.

Kullanım (Claude çalıştırır):
    python panel/progress.py <iş_id> <aşama> <yüzde> "<kısa açıklama>"

Aşamalar: analiz, fikir, uretim, kurgu, kontrol
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import store  # noqa: E402


def main() -> int:
    if len(sys.argv) < 4:
        print(__doc__)
        return 2
    job_id, stage, pct = sys.argv[1], sys.argv[2], sys.argv[3]
    detail = " ".join(sys.argv[4:])
    if stage not in store.STAGE_KEYS or stage in ("sirada", "onay"):
        print("Geçersiz aşama. Şunlardan biri olmalı: analiz, fikir, uretim, kurgu, kontrol")
        return 2
    try:
        pct_i = max(0, min(99, int(float(pct))))
    except ValueError:
        pct_i = 0
    if store.update(job_id, stage=stage, percent=pct_i, detail=detail) is None:
        print("İş bulunamadı:", job_id)
        return 1
    store.add_log(job_id, f"[{stage} %{pct_i}] {detail}", "stage")
    print("ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
