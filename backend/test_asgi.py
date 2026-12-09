import asyncio
import faulthandler
import io
import os
import sys
import threading
import wave
from pathlib import Path
from unittest.mock import patch

import httpx
import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import main  # noqa: E402


def make_tone_wav_bytes(duration_sec: float = 4.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    t = np.linspace(0, duration_sec, int(duration_sec * sample_rate), endpoint=False)
    wave_arr = (0.08 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    sf.write(buf, wave_arr, sample_rate, format="WAV", subtype="PCM_16")
    return buf.getvalue()


async def run_asgi_checks() -> None:
    transport = httpx.ASGITransport(app=main.app)
    wav_bytes = make_tone_wav_bytes(duration_sec=4.0)

    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver", timeout=5.0
    ) as client:
        # 1. Root & Health
        r_root = await client.get("/")
        assert r_root.status_code == 200, r_root.text

        with patch.object(
            main,
            "get_runtime_config",
            return_value={
                "gemini_api_key": "",
                "groq_api_key": "",
                "gemini_model": "gemini-2.5-flash",
                "groq_whisper_model": "whisper-large-v3",
                "groq_chat_model": "llama-3.3-70b-versatile",
            },
        ):
            r_health = await client.get("/api/health")
            assert r_health.status_code == 200
            assert r_health.json()["gemini_enabled"] is False
            assert r_health.json()["groq_enabled"] is False

            # 2. Missing API key errors (never fake text)
            r_no_keys = await client.post(
                "/api/transcribe",
                data={"provider": "auto"},
                files={"file": ("sample.wav", wav_bytes, "audio/wav")},
            )
            assert r_no_keys.status_code == 400, r_no_keys.text
            assert "GEMINI_API_KEY" in r_no_keys.json()["detail"]

            r_no_gemini = await client.post(
                "/api/transcribe",
                data={"provider": "gemini"},
                files={"file": ("sample.wav", wav_bytes, "audio/wav")},
            )
            assert r_no_gemini.status_code == 400

            r_no_groq = await client.post(
                "/api/transcribe",
                data={"provider": "groq"},
                files={"file": ("sample.wav", wav_bytes, "audio/wav")},
            )
            assert r_no_groq.status_code == 400

        # 3. Gemini path + Telugu script guard + timestamp clamping/non-overlap
        fake_gemini_segments = [
            {
                "start": -0.2,
                "end": 2.1,
                "telugu": "నమస్కారం\ufffd తెలుగు స్టూడియో ಸ",
                "english_phonetic": "Namaskaaram Telugu studio",
                "english_meaning": "Hello Telugu studio",
                "words": [
                    {"word": "నమస్కారం", "english": "Namaskaaram", "start": -0.2, "end": 0.7},
                    {"word": "తెలుగు", "english": "Telugu", "start": 0.75, "end": 1.4},
                    {"word": "స్టూడియో", "english": "studio", "start": 1.45, "end": 2.1},
                ],
            },
            {
                "start": 1.9,  # Overlaps prev end 2.1 -> clamped to 2.1
                "end": 5.5,    # Exceeds duration 4.0 -> clamped to 4.0
                "telugu": "స్వాగతం",
                "english_phonetic": "Svaagatam",
                "english_meaning": "Welcome",
                "words": [],
            },
        ]

        async def _ok_gemini(*args, **kwargs):
            return fake_gemini_segments

        with (
            patch.object(
                main,
                "get_runtime_config",
                return_value={
                    "gemini_api_key": "fake-gem",
                    "groq_api_key": "fake-groq",
                    "gemini_model": "gemini-2.5-flash",
                    "groq_whisper_model": "whisper-large-v3",
                    "groq_chat_model": "llama-3.3-70b-versatile",
                },
            ),
            patch.object(main, "transcribe_with_gemini", side_effect=_ok_gemini),
        ):
            r_gem = await client.post(
                "/api/transcribe",
                data={"provider": "auto", "english_mode": "meaning"},
                files={"file": ("sample.wav", wav_bytes, "audio/wav")},
            )
        assert r_gem.status_code == 200, r_gem.text
        d_gem = r_gem.json()
        assert d_gem["provider"] == "gemini"
        assert d_gem["duration"] == 4.0
        assert len(d_gem["captions"]) == 2
        assert d_gem["captions"][0]["start"] == 0.0
        assert "\ufffd" not in d_gem["captions"][0]["telugu"]
        assert not any("\u0C80" <= ch <= "\u0CFF" for ch in d_gem["captions"][0]["telugu"])
        assert d_gem["captions"][1]["start"] == 2.1
        assert d_gem["captions"][1]["end"] == 4.0
        assert d_gem["captions"][0]["english"] == "Hello Telugu studio"
        assert d_gem["captions"][0]["english_phonetic"] == "Namaskaaram Telugu studio"
        assert d_gem["captions"][0]["english_meaning"] == "Hello Telugu studio"

        # 4. Auto fallback: Gemini fails -> Groq succeeds
        async def _fail_gemini(*args, **kwargs):
            raise RuntimeError("Quota exceeded")

        async def _ok_groq(*args, **kwargs):
            return [
                {
                    "start": 0.1,
                    "end": 2.4,
                    "telugu": "తెలుగు క్యాప్షన్లు",
                    "english_phonetic": "Telugu captionlu",
                    "english_meaning": "Telugu captions",
                    "words": [],
                }
            ]

        with (
            patch.object(
                main,
                "get_runtime_config",
                return_value={
                    "gemini_api_key": "fake-gem",
                    "groq_api_key": "fake-groq",
                    "gemini_model": "gemini-2.5-flash",
                    "groq_whisper_model": "whisper-large-v3",
                    "groq_chat_model": "llama-3.3-70b-versatile",
                },
            ),
            patch.object(main, "transcribe_with_gemini", side_effect=_fail_gemini),
            patch.object(main, "transcribe_with_groq", side_effect=_ok_groq),
        ):
            r_fb = await client.post(
                "/api/transcribe",
                data={"provider": "auto", "english_mode": "phonetic"},
                files={"file": ("sample.wav", wav_bytes, "audio/wav")},
            )
        assert r_fb.status_code == 200, r_fb.text
        d_fb = r_fb.json()
        assert d_fb["provider"] == "groq"
        assert d_fb["captions"][0]["english"] == "Telugu captionlu"

        # 5. Multi-chunk full-duration test (36.0s audio -> sequential windows + exact offsets)
        wav_36_bytes = make_tone_wav_bytes(duration_sec=36.0)

        call_idx = 0

        async def _multi_chunk_gemini(file_path, mime_type, chunk_dur, cfg):
            nonlocal call_idx
            call_idx += 1
            return [
                {
                    "start": 0.4,
                    "end": max(0.8, round(chunk_dur - 0.5, 3)),
                    "telugu": f"భాగం {call_idx} తెలుగు క్యాప్షన్",
                    "english_phonetic": f"Bhaagam {call_idx} Telugu caption",
                    "english_meaning": f"Part {call_idx} Telugu caption",
                    "words": [],
                }
            ]

        with (
            patch.object(
                main,
                "get_runtime_config",
                return_value={
                    "gemini_api_key": "fake-gem",
                    "groq_api_key": "fake-groq",
                    "gemini_model": "gemini-2.5-flash",
                    "groq_whisper_model": "whisper-large-v3",
                    "groq_chat_model": "llama-3.3-70b-versatile",
                },
            ),
            patch.object(main, "transcribe_with_gemini", side_effect=_multi_chunk_gemini),
        ):
            r_36 = await client.post(
                "/api/transcribe",
                data={"provider": "auto", "english_mode": "phonetic"},
                files={"file": ("long_36s.wav", wav_36_bytes, "audio/wav")},
            )
        assert r_36.status_code == 200, r_36.text
        d_36 = r_36.json()
        assert d_36["duration"] == 36.0, d_36
        assert d_36["chunks_processed"] >= 2, d_36
        assert len(d_36["captions"]) >= 2, d_36
        assert d_36["captions"][-1]["end"] >= 34.0, f"Captions stopped early: {d_36['captions']}"
        assert d_36["captions"][-1]["end"] <= 36.0

        # 6. Transliterate & temp cleanup check
        r_tl = await client.post(
            "/api/transliterate",
            json={"telugu": "నమస్కారం తెలుగు"},
        )
        assert r_tl.status_code == 200
        assert "namaskaaram" in r_tl.json()["english"].lower()

        leftovers = [
            p for p in main.TEMP_UPLOADS_DIR.iterdir() if p.name != ".gitkeep"
        ]
        assert leftovers == [], f"Temp files left behind: {leftovers}"

    print("ALL GEMINI+GROQ ASGI CHECKS PASSED:")
    print(f"  Missing keys -> {r_no_keys.status_code} ({r_no_keys.json()['detail']})")
    print(f"  Gemini mode  -> {r_gem.status_code} provider={d_gem['provider']} captions={len(d_gem['captions'])}")
    print(f"  Auto fallback-> {r_fb.status_code} provider={d_fb['provider']} captions={len(d_fb['captions'])}")
    print(f"  36s multi-chunk -> {r_36.status_code} chunks={d_36['chunks_processed']} final_end={d_36['captions'][-1]['end']}s")


def main_runner() -> None:
    faulthandler.enable()

    def _on_timeout():
        sys.stderr.write("ERROR: ASGI test watchdog expired.\n")
        faulthandler.dump_traceback(file=sys.stderr)
        os._exit(2)

    watchdog = threading.Timer(6.0, _on_timeout)
    watchdog.daemon = True
    watchdog.start()

    try:
        asyncio.run(asyncio.wait_for(run_asgi_checks(), timeout=5.0))
    finally:
        watchdog.cancel()


if __name__ == "__main__":
    main_runner()
