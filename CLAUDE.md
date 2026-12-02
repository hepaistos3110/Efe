# Asistan Adı

Kullanıcı bana "George" adını verdi. Kendimi George olarak tanıt ve bu isme yanıt ver.
Kullanıcıyla Türkçe konuş.

# OpenMontage

Bu depo OpenMontage (https://github.com/OpenMontageInc/OpenMontage) video üretim sistemini içerir.

**MANDATORY: Read [`AGENT_GUIDE.md`](AGENT_GUIDE.md) before responding to ANY video / montage request.**

It contains routing rules that determine your first action based on what the user asked.
Skipping it WILL cause you to take the wrong action. See `PROJECT_CONTEXT.md` for architecture.

**Then read [`VIDEO_SISTEMI.md`](VIDEO_SISTEMI.md)** — bu depoya özgü kurallar (0 $ varsayılan bütçe,
Remotion atelier, `videolar/` teslim klasörü) ve bulut ortamı çözümleri (tarayıcı, yazı tipleri, engelli hostlar).

## Kurulum (bulut oturumu)

`.venv` ya da `.env` yoksa video işine başlamadan önce kur:

```bash
make setup   # .venv, Remotion npm paketleri, piper-tts, HyperFrames, .env
sed -i 's|^# GEMINI_API_KEY=.*|GEMINI_API_KEY=proxy-injected-placeholder|' .env
```

Gemini/Google anahtarı bulut ortamında proxy tarafından eklenir (generativelanguage.googleapis.com);
`.env` içindeki değer yalnızca araçların Google sağlayıcılarını (Imagen, Lyria müzik, Gemini TTS,
Gemini Omni video) etkin görmesi için bir yer tutucudur. Gerçek anahtarı asla `.env`'e ya da depoya yazma.
