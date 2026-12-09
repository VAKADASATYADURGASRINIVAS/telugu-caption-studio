import asyncio
import base64
import json
import logging
import os
import re
import shutil
import subprocess
import unicodedata
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import av
import httpx
import numpy as np
import soundfile as sf
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from indic_transliteration import sanscript
from indic_transliteration.sanscript import transliterate
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
TEMP_UPLOADS_DIR = BASE_DIR / "temp_uploads"
TEMP_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv(dotenv_path=ENV_PATH, override=False)

logging.basicConfig(level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger("vaniscreen.backend")

ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac", ".webm"}
VALID_PROVIDERS = {"auto", "gemini", "groq"}
VALID_ENGLISH_MODES = {"phonetic", "meaning"}
INLINE_AUDIO_LIMIT_BYTES = 15 * 1024 * 1024  # 15 MB
TARGET_SAMPLE_RATE = 16000
CHUNK_MIN_SEC = 13.0
CHUNK_TARGET_SEC = 16.0
CHUNK_MAX_SEC = 19.0
CHUNK_TRIGGER_SEC = 18.0

MIME_BY_EXT = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".aac": "audio/aac",
    ".flac": "audio/flac",
    ".webm": "audio/webm",
}

PROMPT_LEAK_PATTERNS = (
    r"native telugu script only",
    r"తెలుగు మాటలు,?\s*స్పష్టమైన తెలుగు పదాలు",
    r"transcribe all spoken telugu",
    r"return only valid json",
    r"english_phonetic",
    r"english_meaning",
    r"^telugu\s*:\s*",
    r"^english\s*:\s*",
)


DEFAULT_GEMINI_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-latest",
)
DEFAULT_GROQ_CHAT_MODELS = (
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
)


def get_runtime_config() -> Dict[str, str]:
    """Load backend/.env safely on demand without leaking key values."""
    if ENV_PATH.exists():
        load_dotenv(dotenv_path=ENV_PATH, override=False)
    return {
        "gemini_api_key": os.getenv("GEMINI_API_KEY", "").strip(),
        "groq_api_key": os.getenv("GROQ_API_KEY", "").strip(),
        "gemini_model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite",
        "groq_whisper_model": os.getenv(
            "GROQ_WHISPER_MODEL", "whisper-large-v3"
        ).strip()
        or "whisper-large-v3",
        "groq_chat_model": os.getenv(
            "GROQ_CHAT_MODEL", "openai/gpt-oss-120b"
        ).strip()
        or "openai/gpt-oss-120b",
    }


def guess_audio_mime(ext: str, upload_content_type: Optional[str]) -> str:
    if ext in MIME_BY_EXT:
        return MIME_BY_EXT[ext]
    if upload_content_type and upload_content_type.startswith("audio/"):
        return upload_content_type
    return "audio/wav"


def _decode_with_pyav(file_path: Path, target_sr: int = TARGET_SAMPLE_RATE) -> np.ndarray:
    """Decode any audio format via PyAV without metadata_errors kwargs."""
    resampler = av.AudioResampler(format="s16", layout="mono", rate=target_sr)
    chunks: List[np.ndarray] = []

    with av.open(str(file_path), mode="r") as container:
        audio_streams = [s for s in container.streams if s.type == "audio"]
        if not audio_streams:
            raise ValueError("No audio stream found in uploaded file.")

        for frame in container.decode(audio=0):
            for resampled in resampler.resample(frame):
                chunks.append(resampled.to_ndarray().reshape(-1))

        for resampled in resampler.resample(None):
            chunks.append(resampled.to_ndarray().reshape(-1))

    if not chunks:
        return np.zeros(0, dtype=np.float32)

    pcm_s16 = np.concatenate(chunks)
    return np.ascontiguousarray(pcm_s16.astype(np.float32) / 32768.0)


def _decode_with_soundfile(
    file_path: Path, target_sr: int = TARGET_SAMPLE_RATE
) -> np.ndarray:
    """Decode WAV/FLAC/OGG via soundfile and resample cleanly to 16kHz mono float32."""
    data, sr = sf.read(str(file_path), dtype="float32", always_2d=True)
    mono = data.mean(axis=1)
    if len(mono) == 0:
        return np.zeros(0, dtype=np.float32)

    if sr != target_sr:
        target_len = max(1, int(round(len(mono) * float(target_sr) / float(sr))))
        src_x = np.linspace(0.0, 1.0, num=len(mono), endpoint=False)
        dst_x = np.linspace(0.0, 1.0, num=target_len, endpoint=False)
        mono = np.interp(dst_x, src_x, mono).astype(np.float32)

    return np.ascontiguousarray(mono, dtype=np.float32)


def _decode_with_ffmpeg(
    file_path: Path, target_sr: int = TARGET_SAMPLE_RATE
) -> np.ndarray:
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise FileNotFoundError("ffmpeg executable not found on PATH.")
    cmd = [
        ffmpeg_bin,
        "-nostdin",
        "-threads",
        "0",
        "-i",
        str(file_path),
        "-f",
        "f32le",
        "-ac",
        "1",
        "-acodec",
        "pcm_f32le",
        "-ar",
        str(target_sr),
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    return np.ascontiguousarray(np.frombuffer(proc.stdout, dtype=np.float32))


def decode_audio_to_16khz_mono(
    file_path: Path, target_sr: int = TARGET_SAMPLE_RATE
) -> Tuple[np.ndarray, float]:
    """Decode uploaded audio cleanly into a 1D 16kHz mono float32 waveform."""
    ext = file_path.suffix.lower()
    decoders = (
        [_decode_with_soundfile, _decode_with_pyav, _decode_with_ffmpeg]
        if ext in {".wav", ".flac", ".ogg"}
        else [_decode_with_pyav, _decode_with_soundfile, _decode_with_ffmpeg]
    )
    errors: List[str] = []
    for decoder in decoders:
        try:
            waveform = decoder(file_path, target_sr=target_sr)
            if waveform.ndim != 1:
                waveform = waveform.reshape(-1)
            waveform = np.ascontiguousarray(waveform, dtype=np.float32)
            if len(waveform) > 0:
                return waveform, round(len(waveform) / float(target_sr), 3)
        except Exception as exc:
            errors.append(f"{decoder.__name__}: {exc}")

    raise RuntimeError("Could not decode audio file (" + "; ".join(errors) + ")")


def measure_audio_duration(file_path: Path) -> float:
    """Measure exact audio duration in seconds using soundfile or PyAV."""
    try:
        info = sf.info(str(file_path))
        if info.frames > 0 and info.samplerate > 0:
            return round(info.frames / float(info.samplerate), 3)
    except Exception:
        pass

    try:
        with av.open(str(file_path), mode="r") as container:
            audio_streams = [s for s in container.streams if s.type == "audio"]
            if not audio_streams:
                raise ValueError("No audio stream found in uploaded file.")

            stream = audio_streams[0]
            if stream.duration is not None and stream.time_base is not None:
                dur = float(stream.duration * stream.time_base)
                if dur > 0:
                    return round(dur, 3)

            if container.duration is not None:
                dur = float(container.duration / av.time_base)
                if dur > 0:
                    return round(dur, 3)

            total_samples = 0
            sample_rate = stream.rate or TARGET_SAMPLE_RATE
            for frame in container.decode(audio=0):
                total_samples += frame.samples
                if frame.sample_rate:
                    sample_rate = frame.sample_rate
            if total_samples > 0 and sample_rate > 0:
                return round(total_samples / float(sample_rate), 3)
    except Exception as exc:
        logger.warning("Audio duration probe warning for %s: %s", file_path.name, exc)
    return 0.0


def _find_quietest_split_sample(
    waveform: np.ndarray,
    start_sample: int,
    sr: int = TARGET_SAMPLE_RATE,
) -> int:
    """Pick the lowest-energy 100ms boundary between CHUNK_MIN_SEC and CHUNK_MAX_SEC."""
    min_idx = min(len(waveform), start_sample + int(CHUNK_MIN_SEC * sr))
    max_idx = min(len(waveform), start_sample + int(CHUNK_MAX_SEC * sr))
    if max_idx <= min_idx + int(0.2 * sr):
        return min(len(waveform), start_sample + int(CHUNK_TARGET_SEC * sr))

    step = int(0.1 * sr)  # 100ms hop
    best_idx = min(len(waveform), start_sample + int(CHUNK_TARGET_SEC * sr))
    best_rms = float("inf")

    for pos in range(min_idx, max_idx - step + 1, step):
        frame = waveform[pos : pos + step]
        rms = float(np.sqrt(np.mean(frame * frame)))
        if rms < best_rms:
            best_rms = rms
            best_idx = pos + step // 2

    return best_idx


def create_audio_chunks(
    waveform: np.ndarray,
    exact_duration: float,
    chunk_prefix: str,
    sr: int = TARGET_SAMPLE_RATE,
) -> List[Dict[str, Any]]:
    """
    Split audio longer than CHUNK_TRIGGER_SEC into sequential pause-aligned
    16kHz PCM WAV chunks so every second up to exact_duration is transcribed.
    """
    total_samples = len(waveform)
    if total_samples == 0:
        return []

    chunks: List[Dict[str, Any]] = []
    if exact_duration <= CHUNK_TRIGGER_SEC:
        chunk_path = TEMP_UPLOADS_DIR / f"{chunk_prefix}_0.wav"
        sf.write(str(chunk_path), waveform, sr, subtype="PCM_16")
        rms = float(np.sqrt(np.mean(waveform * waveform)))
        chunks.append(
            {
                "index": 1,
                "path": chunk_path,
                "offset": 0.0,
                "duration": round(total_samples / float(sr), 3),
                "rms": rms,
            }
        )
        return chunks

    cursor = 0
    idx = 0
    max_tail_samples = int((CHUNK_MAX_SEC + 2.0) * sr)

    while cursor < total_samples:
        remaining = total_samples - cursor
        if remaining <= max_tail_samples:
            end_sample = total_samples
        else:
            end_sample = _find_quietest_split_sample(waveform, cursor, sr=sr)
            if end_sample <= cursor:
                end_sample = min(total_samples, cursor + int(CHUNK_TARGET_SEC * sr))

        slice_arr = waveform[cursor:end_sample]
        if len(slice_arr) < int(0.1 * sr):
            break

        idx += 1
        chunk_path = TEMP_UPLOADS_DIR / f"{chunk_prefix}_{idx}.wav"
        sf.write(str(chunk_path), slice_arr, sr, subtype="PCM_16")
        rms = float(np.sqrt(np.mean(slice_arr * slice_arr)))
        chunks.append(
            {
                "index": idx,
                "path": chunk_path,
                "offset": round(cursor / float(sr), 3),
                "duration": round(len(slice_arr) / float(sr), 3),
                "rms": rms,
            }
        )
        cursor = end_sample

    return chunks


def is_prompt_or_meta_leak(text: str) -> bool:
    """Reject accidental prompt/meta echo from transcription or LLM calls."""
    cleaned = (text or "").strip().lower()
    if not cleaned:
        return True
    for pat in PROMPT_LEAK_PATTERNS:
        if re.search(pat, cleaned, flags=re.IGNORECASE):
            return True
    return False


def sanitize_telugu_text(text: str) -> str:
    """
    Normalize Telugu text to NFC, convert any stray Kannada/Devanagari script
    characters to native Telugu Unicode (U+0C00-U+0C7F), and strip U+FFFD/controls.
    """
    normalized = unicodedata.normalize("NFC", text or "")
    for pat in (r"^(?:telugu|caption|text)\s*:\s*",):
        normalized = re.sub(pat, "", normalized, flags=re.IGNORECASE)

    if re.search(r"[\u0C80-\u0CFF]", normalized):
        try:
            normalized = re.sub(
                r"[\u0C80-\u0CFF]+",
                lambda m: transliterate(m.group(0), sanscript.KANNADA, sanscript.TELUGU),
                normalized,
            )
        except Exception:
            pass
    if re.search(r"[\u0900-\u097F]", normalized):
        try:
            normalized = re.sub(
                r"[\u0900-\u097F]+",
                lambda m: transliterate(
                    m.group(0), sanscript.DEVANAGARI, sanscript.TELUGU
                ),
                normalized,
            )
        except Exception:
            pass

    cleaned = "".join(
        ch
        for ch in normalized
        if ch != "\ufffd" and not unicodedata.category(ch).startswith("C")
    )
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if is_prompt_or_meta_leak(cleaned):
        return ""
    return cleaned


def sanitize_english_text(
    text: str,
    strip_itrans_artifacts: bool = False,
    strip_diacritics: bool = False,
) -> str:
    """Normalize English text cleanly, removing replacement/control characters and optional diacritics."""
    normalized = unicodedata.normalize("NFKD" if strip_diacritics else "NFC", text or "")
    if strip_diacritics:
        normalized = "".join(
            ch for ch in normalized if unicodedata.category(ch) != "Mn"
        )
        normalized = unicodedata.normalize("NFC", normalized)
    normalized = re.sub(
        r"^(?:english|phonetic|meaning)\s*:\s*", "", normalized, flags=re.IGNORECASE
    )
    cleaned = "".join(
        ch
        for ch in normalized
        if ch != "\ufffd" and not unicodedata.category(ch).startswith("C")
    )
    if strip_itrans_artifacts:
        cleaned = re.sub(r"[~^]+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if is_prompt_or_meta_leak(cleaned):
        return ""
    return cleaned


def itrans_to_readable_english(itrans_text: str) -> str:
    """Clean raw ITRANS output into natural, readable Telugish phonetic text."""
    if not itrans_text:
        return ""

    text = itrans_text.strip()
    replacements = [
        (r"R\^i|RRi", "ru"),
        (r"R\^I|RRI", "roo"),
        (r"L\^i|LLi", "lu"),
        (r"kSh|x", "ksh"),
        (r"GY|j~n|dny", "gn"),
        (r"~N|N\^", "ng"),
        (r"~n", "ny"),
        (r"Ch", "chh"),
        (r"ch", "ch"),
        (r"Sh", "sh"),
        (r"sh", "sh"),
        (r"S", "sh"),
        (r"Th", "th"),
        (r"Dh", "dh"),
        (r"T", "t"),
        (r"D", "d"),
        (r"N", "n"),
        (r"L", "l"),
        (r"H", "h"),
        (r"\.N|\.n", "n"),
        (r"\.a", ""),
        (r"\.h", ""),
    ]
    for pattern, repl in replacements:
        text = re.sub(pattern, repl, text)

    text = re.sub(r"M(?=[pbmPBM])", "m", text)
    text = re.sub(r"M(?=\b|[\s,.;:!?\"'\)\]])", "m", text)
    text = re.sub(r"M", "n", text)

    for src, dst in (("è", "e"), ("È", "e"), ("ò", "o"), ("Ò", "o")):
        text = text.replace(src, dst)

    for src, dst in (("A", "aa"), ("I", "ee"), ("U", "oo"), ("E", "e"), ("O", "o")):
        text = text.replace(src, dst)

    text = sanitize_english_text(text, strip_itrans_artifacts=True)
    text = re.sub(r"([aeiou])\1{2,}", r"\1\1", text, flags=re.IGNORECASE)
    text = text.lower()
    if text:
        text = text[0].upper() + text[1:]
        text = re.sub(
            r"([.!?]\s+)([a-z])",
            lambda m: m.group(1) + m.group(2).upper(),
            text,
        )
    return sanitize_english_text(text, strip_itrans_artifacts=True)


def _apply_sentence_case_preserving_english(text: str) -> str:
    if not text:
        return ""
    out = text[0].upper() + text[1:]
    return re.sub(
        r"([.!?]\s+)([a-z])",
        lambda m: m.group(1) + m.group(2).upper(),
        out,
    )


def telugu_to_phonetic_english(telugu_text: str) -> str:
    """
    Transliterate Telugu Unicode spans locally via indic_transliteration
    while preserving any existing Latin words.
    """
    cleaned = sanitize_telugu_text(telugu_text)
    if not cleaned:
        return ""
    if not re.search(r"[\u0C00-\u0C7F]", cleaned):
        return sanitize_english_text(cleaned, strip_itrans_artifacts=True)

    try:
        def _replace_telugu_span(match: re.Match) -> str:
            span = match.group(0)
            itrans_raw = transliterate(span, sanscript.TELUGU, sanscript.ITRANS)
            return itrans_to_readable_english(itrans_raw).lower()

        converted = re.sub(r"[\u0C00-\u0C7F]+", _replace_telugu_span, cleaned)
        converted = sanitize_english_text(converted, strip_itrans_artifacts=True)
        return _apply_sentence_case_preserving_english(converted)
    except Exception as exc:
        logger.warning("Local transliteration fallback failed (%s).", exc)
        return sanitize_english_text(cleaned, strip_itrans_artifacts=True)


def _extract_json_payload(raw_text: str) -> Any:
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return json.loads(text)


def _split_words_into_caption_chunks(
    words: List[dict],
    max_words: int = 5,
) -> List[List[dict]]:
    """Split long word lists into concise 3-6 word chunks on pauses or punctuation."""
    if not words:
        return []

    chunks: List[List[dict]] = []
    current: List[dict] = []

    for idx, w in enumerate(words):
        current.append(w)
        remaining = len(words) - 1 - idx
        next_w = words[idx + 1] if remaining > 0 else None
        pause_after = (next_w["start"] - w["end"]) if next_w else 0.0
        ends_clause = bool(re.search(r"[,.\!\?]$", w["word"]))

        should_break = False
        if len(current) >= max_words:
            should_break = not (remaining == 1 and len(current) < 6)
        elif len(current) >= 3 and (ends_clause or pause_after >= 0.35):
            should_break = not (remaining == 1 and len(current) < 6)

        if should_break or remaining == 0:
            chunks.append(current)
            current = []

    return chunks


def _build_even_words(
    telugu_text: str,
    english_text: str,
    start: float,
    end: float,
) -> List[dict]:
    t_tokens = [t for t in telugu_text.split(" ") if t]
    if not t_tokens:
        return []
    e_tokens = [t for t in english_text.split(" ") if t]
    span = max(0.05, end - start)
    step = span / len(t_tokens)
    out = []
    for idx, tok in enumerate(t_tokens):
        w_start = round(start + idx * step, 3)
        w_end = round(min(end, start + (idx + 1) * step), 3)
        if w_end <= w_start:
            w_end = round(min(end, w_start + 0.02), 3)
        eng_tok = (
            e_tokens[idx]
            if idx < len(e_tokens)
            else telugu_to_phonetic_english(tok)
        )
        out.append(
            {
                "word": tok,
                "english": sanitize_english_text(eng_tok),
                "start": w_start,
                "end": max(w_start, w_end),
            }
        )
    return out


def _offset_and_clamp_chunk_segments(
    raw_segments: List[dict],
    offset: float,
    chunk_duration: float,
    total_duration: float,
) -> List[dict]:
    """Shift chunk-local timestamps by offset and bound strictly inside chunk/total duration."""
    chunk_end_limit = min(total_duration, round(offset + chunk_duration, 3))
    shifted: List[dict] = []

    for seg in raw_segments or []:
        telugu_text = sanitize_telugu_text(str(seg.get("telugu", "")))
        if not telugu_text:
            continue

        local_start = float(seg.get("start", 0.0))
        local_end = float(seg.get("end", chunk_duration))
        abs_start = round(max(offset, min(offset + local_start, chunk_end_limit)), 3)
        abs_end = round(max(abs_start, min(offset + local_end, chunk_end_limit)), 3)
        if abs_end - abs_start < 0.05:
            continue

        shifted_words = []
        for w in seg.get("words") or []:
            w_word = sanitize_telugu_text(str(w.get("word", "")))
            if not w_word:
                continue
            ws = round(
                max(abs_start, min(offset + float(w.get("start", local_start)), abs_end)),
                3,
            )
            we = round(
                max(ws, min(offset + float(w.get("end", local_end)), abs_end)), 3
            )
            shifted_words.append(
                {
                    "word": w_word,
                    "english": sanitize_english_text(
                        str(w.get("english") or telugu_to_phonetic_english(w_word))
                    ),
                    "start": ws,
                    "end": max(ws, we),
                }
            )

        shifted.append(
            {
                "start": abs_start,
                "end": abs_end,
                "telugu": telugu_text,
                "english_phonetic": sanitize_english_text(
                    str(seg.get("english_phonetic") or seg.get("english") or "")
                ),
                "english_meaning": sanitize_english_text(
                    str(seg.get("english_meaning") or "")
                ),
                "words": shifted_words,
            }
        )

    return shifted


def finalize_captions(
    raw_segments: List[dict],
    duration: float,
    english_mode: str = "phonetic",
) -> List[dict]:
    """
    Strictly clamp all caption segments and word timings within [0.0, duration],
    sort chronologically, and guarantee zero overlapping segments.
    """
    if duration <= 0 or not raw_segments:
        return []

    max_dur = round(float(duration), 3)
    cleaned_items: List[dict] = []

    for seg in raw_segments:
        telugu_text = sanitize_telugu_text(str(seg.get("telugu", "")))
        if not telugu_text:
            continue

        start = round(max(0.0, min(float(seg.get("start", 0.0)), max_dur)), 3)
        end = round(max(start, min(float(seg.get("end", max_dur)), max_dur)), 3)
        if end - start < 0.05:
            continue

        phonetic = sanitize_english_text(
            str(seg.get("english_phonetic") or seg.get("english") or ""),
            strip_diacritics=True,
        )
        if not phonetic:
            phonetic = telugu_to_phonetic_english(telugu_text)

        meaning = sanitize_english_text(str(seg.get("english_meaning") or ""))
        if not meaning:
            meaning = phonetic

        raw_words = seg.get("words") or []
        valid_words: List[dict] = []
        for w in raw_words:
            w_word = sanitize_telugu_text(str(w.get("word", "")))
            if not w_word:
                continue
            w_start = round(max(start, min(float(w.get("start", start)), end)), 3)
            w_end = round(max(w_start, min(float(w.get("end", end)), end)), 3)
            if w_end <= w_start:
                w_end = round(min(end, w_start + 0.04), 3)
            w_eng = sanitize_english_text(
                str(w.get("english") or telugu_to_phonetic_english(w_word)),
                strip_diacritics=True,
            )
            valid_words.append(
                {
                    "word": w_word,
                    "english": w_eng,
                    "start": w_start,
                    "end": max(w_start, w_end),
                }
            )

        if not valid_words:
            valid_words = _build_even_words(telugu_text, phonetic, start, end)

        if len(valid_words) > 6:
            word_groups = _split_words_into_caption_chunks(valid_words, max_words=5)
            meaning_tokens = [m for m in meaning.split(" ") if m]
            total_w = max(1, len(valid_words))
            m_cursor = 0
            for g_idx, group in enumerate(word_groups):
                g_telugu = sanitize_telugu_text(" ".join(w["word"] for w in group))
                g_phonetic = sanitize_english_text(
                    " ".join(w["english"] for w in group), strip_diacritics=True
                )
                if len(meaning_tokens) >= len(word_groups) * 2:
                    if g_idx == len(word_groups) - 1:
                        g_meaning_slice = meaning_tokens[m_cursor:]
                    else:
                        take = max(
                            1,
                            round(len(meaning_tokens) * (len(group) / float(total_w))),
                        )
                        g_meaning_slice = meaning_tokens[m_cursor : m_cursor + take]
                        m_cursor += len(g_meaning_slice)
                    g_meaning = " ".join(g_meaning_slice) or meaning
                else:
                    g_meaning = meaning

                cleaned_items.append(
                    {
                        "start": group[0]["start"],
                        "end": group[-1]["end"],
                        "telugu": g_telugu or telugu_text,
                        "english_phonetic": g_phonetic or phonetic,
                        "english_meaning": g_meaning,
                        "words": group,
                    }
                )
        else:
            cleaned_items.append(
                {
                    "start": start,
                    "end": end,
                    "telugu": telugu_text,
                    "english_phonetic": phonetic,
                    "english_meaning": meaning,
                    "words": valid_words,
                }
            )

    cleaned_items.sort(key=lambda item: (item["start"], item["end"]))
    non_overlapping: List[dict] = []
    prev_end = 0.0

    for item in cleaned_items:
        start = max(prev_end, item["start"])
        end = min(max_dur, item["end"])
        if end - start < 0.05:
            continue

        words_out: List[dict] = []
        w_cursor = start
        for w in sorted(item["words"], key=lambda x: (x["start"], x["end"])):
            ws = round(max(w_cursor, min(w["start"], end)), 3)
            we = round(max(ws, min(w["end"], end)), 3)
            if we <= ws and end - ws >= 0.02:
                we = round(min(end, ws + 0.04), 3)
            if we > ws:
                words_out.append(
                    {
                        "word": w["word"],
                        "english": w["english"],
                        "start": ws,
                        "end": we,
                    }
                )
                w_cursor = we

        if not words_out:
            words_out = _build_even_words(
                item["telugu"], item["english_phonetic"], start, end
            )

        english_primary = (
            item["english_meaning"]
            if english_mode == "meaning"
            else item["english_phonetic"]
        )
        non_overlapping.append(
            {
                "id": len(non_overlapping) + 1,
                "start": round(start, 3),
                "end": round(end, 3),
                "telugu": item["telugu"],
                "english": english_primary,
                "english_phonetic": item["english_phonetic"],
                "english_meaning": item["english_meaning"],
                "words": words_out,
            }
        )
        prev_end = round(end, 3)

    return non_overlapping


async def _upload_to_gemini_files(
    client: httpx.AsyncClient,
    api_key: str,
    audio_bytes: bytes,
    mime_type: str,
    display_name: str,
) -> Tuple[str, str]:
    init_resp = await client.post(
        "https://generativelanguage.googleapis.com/upload/v1beta/files",
        headers={
            "x-goog-api-key": api_key,
            "X-Goog-Upload-Protocol": "resumable",
            "X-Goog-Upload-Command": "start",
            "X-Goog-Upload-Header-Content-Length": str(len(audio_bytes)),
            "X-Goog-Upload-Header-Content-Type": mime_type,
            "Content-Type": "application/json",
        },
        json={"file": {"display_name": display_name}},
    )
    init_resp.raise_for_status()
    upload_url = init_resp.headers.get("X-Goog-Upload-URL")
    if not upload_url:
        raise RuntimeError("Gemini Files API did not return an upload URL.")

    up_resp = await client.post(
        upload_url,
        headers={
            "x-goog-api-key": api_key,
            "Content-Length": str(len(audio_bytes)),
            "X-Goog-Upload-Offset": "0",
            "X-Goog-Upload-Command": "upload, finalize",
        },
        content=audio_bytes,
    )
    up_resp.raise_for_status()
    file_info = up_resp.json().get("file", {})
    uri = file_info.get("uri")
    name = file_info.get("name", "")
    if not uri:
        raise RuntimeError("Gemini Files API upload response missing file URI.")
    return uri, name


async def transcribe_with_gemini(
    file_path: Path,
    mime_type: str,
    chunk_duration: float,
    config: Dict[str, str],
) -> List[dict]:
    """
    Transcribe one audio window with Gemini multimodal audio understanding
    using high output token budget and strict Telugu script rules.
    """
    api_key = config["gemini_api_key"]
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured in backend/.env.")

    model = config["gemini_model"]
    audio_bytes = file_path.read_bytes()

    prompt = (
        f"You are an expert Telugu audio transcriptionist. This audio clip is {chunk_duration:.3f} seconds long "
        "and the spoken language is Telugu (te).\n"
        "Strict rules:\n"
        f"1. Transcribe the ENTIRE clip from 0.000s all the way to {chunk_duration:.3f}s — do NOT stop halfway.\n"
        "2. Transcribe ALL spoken Telugu accurately in NATIVE TELUGU UNICODE SCRIPT (తెలుగు, U+0C00–U+0C7F) ONLY. "
        "NEVER output Kannada script (like ಸ, ಹೊ), Hindi/Devanagari script, or random English words when Telugu is spoken.\n"
        "3. Only keep English letters if the speaker genuinely speaks an English word or brand name.\n"
        "4. Split captions into concise 3 to 6 word segments aligned tightly to when words are spoken.\n"
        f"5. Every start and end timestamp MUST be in seconds strictly within [0.0, {chunk_duration:.3f}], sorted chronologically, with NO overlaps.\n"
        "6. Skip pure silence or background music. Never include meta commentary or label prefixes.\n"
        "7. For each segment provide:\n"
        "   - 'telugu': native Telugu script (తెలుగు)\n"
        "   - 'english_phonetic': clean readable Telugish Romanization\n"
        "   - 'english_meaning': natural English translation\n"
        "   - 'words': array of word timings {'word': Telugu word, 'english': Telugish word, 'start': float, 'end': float}\n"
        "Return ONLY valid JSON matching the schema."
    )

    response_schema = {
        "type": "OBJECT",
        "properties": {
            "captions": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "start": {"type": "NUMBER"},
                        "end": {"type": "NUMBER"},
                        "telugu": {"type": "STRING"},
                        "english_phonetic": {"type": "STRING"},
                        "english_meaning": {"type": "STRING"},
                        "words": {
                            "type": "ARRAY",
                            "items": {
                                "type": "OBJECT",
                                "properties": {
                                    "word": {"type": "STRING"},
                                    "english": {"type": "STRING"},
                                    "start": {"type": "NUMBER"},
                                    "end": {"type": "NUMBER"},
                                },
                                "required": ["word", "english", "start", "end"],
                            },
                        },
                    },
                    "required": [
                        "start",
                        "end",
                        "telugu",
                        "english_phonetic",
                        "english_meaning",
                    ],
                },
            }
        },
        "required": ["captions"],
    }

    uploaded_file_name = ""
    async with httpx.AsyncClient(timeout=90.0) as client:
        try:
            if len(audio_bytes) <= INLINE_AUDIO_LIMIT_BYTES:
                audio_part: Dict[str, Any] = {
                    "inlineData": {
                        "mimeType": mime_type,
                        "data": base64.b64encode(audio_bytes).decode("ascii"),
                    }
                }
            else:
                file_uri, uploaded_file_name = await _upload_to_gemini_files(
                    client, api_key, audio_bytes, mime_type, file_path.name
                )
                audio_part = {
                    "fileData": {"mimeType": mime_type, "fileUri": file_uri}
                }

            generation_config: Dict[str, Any] = {
                "temperature": 0.1,
                "maxOutputTokens": 8192,
                "responseMimeType": "application/json",
                "responseSchema": response_schema,
            }

            candidate_models = list(
                dict.fromkeys([model, *DEFAULT_GEMINI_MODELS])
            )
            resp = None
            last_err = ""
            for m_idx, candidate_model in enumerate(candidate_models):
                endpoint = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{candidate_model}:generateContent"
                )
                resp = await client.post(
                    endpoint,
                    headers={"x-goog-api-key": api_key},
                    json={
                        "contents": [{"parts": [{"text": prompt}, audio_part]}],
                        "generationConfig": generation_config,
                    },
                )
                if resp.status_code in {404, 429, 500, 502, 503, 504}:
                    last_err = f"{candidate_model} HTTP {resp.status_code}"
                    logger.warning(
                        "Gemini model '%s' returned HTTP %s; trying next candidate.",
                        candidate_model,
                        resp.status_code,
                    )
                    if m_idx < len(candidate_models) - 1:
                        await asyncio.sleep(0.5)
                    continue
                break

            if resp is None:
                raise RuntimeError("Gemini request did not execute.")
            if resp.status_code >= 400:
                raise RuntimeError(
                    f"Gemini API HTTP {resp.status_code} ({last_err}): {resp.text[:300]}"
                )

            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise RuntimeError("Gemini returned no candidates.")
            finish_reason = candidates[0].get("finishReason", "")
            if finish_reason == "MAX_TOKENS":
                logger.warning(
                    "Gemini hit MAX_TOKENS on chunk (%s); partial JSON may occur.",
                    file_path.name,
                )
            parts = candidates[0].get("content", {}).get("parts") or []
            raw_text = "".join(p.get("text", "") for p in parts)
            parsed = _extract_json_payload(raw_text)
            raw_captions = (
                parsed.get("captions", []) if isinstance(parsed, dict) else parsed
            )
            if not isinstance(raw_captions, list):
                raise RuntimeError("Gemini returned unexpected JSON structure.")
            return raw_captions
        finally:
            if uploaded_file_name:
                try:
                    await client.delete(
                        f"https://generativelanguage.googleapis.com/v1beta/{uploaded_file_name}",
                        headers={"x-goog-api-key": api_key},
                    )
                except Exception:
                    pass


async def _refine_groq_captions_with_llm(
    client: httpx.AsyncClient,
    api_key: str,
    chat_model: str,
    segments: List[dict],
) -> List[dict]:
    """
    Use Groq LLM to guarantee pure native Telugu script (no Kannada/Hindi drift)
    and generate both accurate Telugish phonetic text and natural English meaning.
    """
    if not segments:
        return segments

    compact_input = [
        {
            "id": idx + 1,
            "start": s["start"],
            "end": s["end"],
            "raw_text": s["telugu"],
        }
        for idx, s in enumerate(segments)
    ]

    sys_msg = (
        "You are a Telugu caption editor. Each item is spoken Telugu audio transcribed by Whisper.\n"
        "Rules:\n"
        "1. Fix any mis-scripted Kannada (ಸ, ಹೊ), Devanagari, or garbled characters into accurate NATIVE TELUGU UNICODE SCRIPT (తెలుగు, U+0C00–U+0C7F) ONLY.\n"
        "2. Provide 'english_phonetic': natural readable Telugish Romanization using ONLY plain ASCII letters (a-z, A-Z) — NO macrons or diacritics like ā, ī, ū, ṁ, ṇ, ṛ.\n"
        "3. Provide 'english_meaning': natural English translation of the spoken Telugu.\n"
        "4. Include EVERY input 'id' in your response.\n"
        "Return ONLY valid JSON: {\"captions\": [{\"id\": int, \"telugu\": str, \"english_phonetic\": str, \"english_meaning\": str}]}."
    )

    try:
        candidate_chat_models = list(
            dict.fromkeys([chat_model, *DEFAULT_GROQ_CHAT_MODELS])
        )
        resp = None
        for candidate_chat in candidate_chat_models:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": candidate_chat,
                    "temperature": 0.1,
                    "max_tokens": 4096,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": sys_msg},
                        {
                            "role": "user",
                            "content": json.dumps(compact_input, ensure_ascii=False),
                        },
                    ],
                },
            )
            if resp.status_code == 404:
                logger.warning("Groq chat model '%s' returned 404; trying next.", candidate_chat)
                continue
            break

        if resp is None or resp.status_code >= 400:
            logger.warning(
                "Groq LLM refinement skipped (HTTP %s); using sanitized Whisper text.",
                resp.status_code if resp is not None else "none",
            )
            return segments

        content = (
            resp.json()
            .get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
        )
        parsed = _extract_json_payload(content)
        refined_list = parsed.get("captions", []) if isinstance(parsed, dict) else []
        by_id = {
            item.get("id"): item
            for item in refined_list
            if isinstance(item, dict) and "id" in item
        }

        for idx, seg in enumerate(segments):
            match = by_id.get(idx + 1)
            if not match:
                continue
            refined_telugu = sanitize_telugu_text(str(match.get("telugu", "")))
            if refined_telugu:
                seg["telugu"] = refined_telugu
            refined_phonetic = (
                sanitize_english_text(
                    str(match["english_phonetic"]), strip_diacritics=True
                )
                if match.get("english_phonetic")
                else seg.get("english_phonetic")
                or telugu_to_phonetic_english(seg["telugu"])
            )
            seg["english_phonetic"] = refined_phonetic
            if match.get("english_meaning"):
                seg["english_meaning"] = sanitize_english_text(
                    str(match["english_meaning"])
                )

            t_tokens = [t for t in seg["telugu"].split(" ") if t]
            e_tokens = [t for t in refined_phonetic.split(" ") if t]
            existing_words = seg.get("words") or []
            if existing_words and len(existing_words) == len(t_tokens):
                for w_idx, w_item in enumerate(existing_words):
                    w_item["word"] = t_tokens[w_idx]
                    w_item["english"] = (
                        e_tokens[w_idx]
                        if w_idx < len(e_tokens)
                        else telugu_to_phonetic_english(t_tokens[w_idx])
                    )
            else:
                seg["words"] = _build_even_words(
                    seg["telugu"],
                    refined_phonetic,
                    seg["start"],
                    seg["end"],
                )
    except Exception as exc:
        logger.warning("Groq LLM refinement warning (%s).", exc)

    return segments


async def transcribe_with_groq(
    file_path: Path,
    mime_type: str,
    chunk_duration: float,
    config: Dict[str, str],
) -> List[dict]:
    """
    Transcribe one audio window via Groq Whisper (whisper-large-v3) with word/segment
    timestamps, then refine script & dual English modes via Groq LLM.
    """
    api_key = config["groq_api_key"]
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not configured in backend/.env.")

    whisper_model = config["groq_whisper_model"]
    chat_model = config["groq_chat_model"]
    audio_bytes = file_path.read_bytes()

    async with httpx.AsyncClient(timeout=90.0) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {api_key}"},
            data={
                "model": whisper_model,
                "language": "te",
                "response_format": "verbose_json",
                "temperature": "0",
                "timestamp_granularities[]": ["word", "segment"],
            },
            files={"file": (file_path.name, audio_bytes, mime_type)},
        )
        if resp.status_code >= 400:
            raise RuntimeError(
                f"Groq Whisper API HTTP {resp.status_code}: {resp.text[:300]}"
            )

        data = resp.json()
        top_words = data.get("words") or []
        raw_segments = data.get("segments") or []

        chunked_segments: List[dict] = []

        if top_words:
            clean_words = []
            for w in top_words:
                w_text = sanitize_telugu_text(str(w.get("word", "")))
                if not w_text:
                    continue
                ws = max(0.0, min(float(w.get("start", 0.0)), chunk_duration))
                we = max(ws, min(float(w.get("end", ws + 0.05)), chunk_duration))
                clean_words.append(
                    {
                        "word": w_text,
                        "english": telugu_to_phonetic_english(w_text),
                        "start": round(ws, 3),
                        "end": round(we, 3),
                    }
                )
            for group in _split_words_into_caption_chunks(clean_words, max_words=5):
                phrase = sanitize_telugu_text(" ".join(x["word"] for x in group))
                if not phrase:
                    continue
                chunked_segments.append(
                    {
                        "start": group[0]["start"],
                        "end": group[-1]["end"],
                        "telugu": phrase,
                        "english_phonetic": telugu_to_phonetic_english(phrase),
                        "english_meaning": "",
                        "words": group,
                    }
                )
        elif raw_segments:
            for seg in raw_segments:
                no_speech = float(seg.get("no_speech_prob", 0.0) or 0.0)
                if no_speech > 0.88:
                    continue
                seg_text = sanitize_telugu_text(str(seg.get("text", "")))
                if not seg_text:
                    continue
                s0 = round(max(0.0, min(float(seg.get("start", 0.0)), chunk_duration)), 3)
                e0 = round(max(s0, min(float(seg.get("end", chunk_duration)), chunk_duration)), 3)
                if e0 - s0 < 0.05:
                    continue
                even_words = _build_even_words(
                    seg_text, telugu_to_phonetic_english(seg_text), s0, e0
                )
                for group in _split_words_into_caption_chunks(even_words, max_words=5):
                    phrase = sanitize_telugu_text(" ".join(x["word"] for x in group))
                    chunked_segments.append(
                        {
                            "start": group[0]["start"],
                            "end": group[-1]["end"],
                            "telugu": phrase,
                            "english_phonetic": telugu_to_phonetic_english(phrase),
                            "english_meaning": "",
                            "words": group,
                        }
                    )
        elif data.get("text"):
            full_text = sanitize_telugu_text(str(data["text"]))
            if full_text:
                even_words = _build_even_words(
                    full_text, telugu_to_phonetic_english(full_text), 0.0, chunk_duration
                )
                for group in _split_words_into_caption_chunks(even_words, max_words=5):
                    phrase = sanitize_telugu_text(" ".join(x["word"] for x in group))
                    chunked_segments.append(
                        {
                            "start": group[0]["start"],
                            "end": group[-1]["end"],
                            "telugu": phrase,
                            "english_phonetic": telugu_to_phonetic_english(phrase),
                            "english_meaning": "",
                            "words": group,
                        }
                    )

        return await _refine_groq_captions_with_llm(
            client, api_key, chat_model, chunked_segments
        )


async def _transcribe_single_window(
    chunk_path: Path,
    mime_type: str,
    chunk_duration: float,
    chunk_rms: float,
    attempts: List[str],
    cfg: Dict[str, str],
) -> Tuple[str, str, List[dict], List[str]]:
    """Run provider attempts (with fallback when auto) on one audio window."""
    errors: List[str] = []
    for idx, prov in enumerate(attempts):
        try:
            if prov == "gemini":
                raw_caps = await transcribe_with_gemini(
                    chunk_path, mime_type, chunk_duration, cfg
                )
                model_name = cfg["gemini_model"]
            else:
                raw_caps = await transcribe_with_groq(
                    chunk_path, mime_type, chunk_duration, cfg
                )
                model_name = cfg["groq_whisper_model"]

            # If active audio has speech energy but provider returned empty, try fallback
            if not raw_caps and chunk_rms >= 0.008 and idx < len(attempts) - 1:
                raise RuntimeError(
                    f"{prov} returned 0 captions on active audio (rms={chunk_rms:.4f})"
                )

            if idx > 0:
                logger.info(
                    "Fallback provider '%s' succeeded for window (duration=%.3fs).",
                    prov,
                    chunk_duration,
                )
            return prov, model_name, raw_caps, errors
        except Exception as exc:
            logger.warning(
                "Provider '%s' failed on window (duration=%.3fs): %s",
                prov,
                chunk_duration,
                exc,
            )
            errors.append(f"{prov}: {exc}")

    return "", "", [], errors


class TransliterateRequest(BaseModel):
    telugu: str = Field(..., min_length=1, max_length=2000)


class WordTimingOut(BaseModel):
    word: str
    english: str
    start: float
    end: float


class CaptionSegmentOut(BaseModel):
    id: int
    start: float
    end: float
    telugu: str
    english: str
    english_phonetic: str
    english_meaning: str
    words: List[WordTimingOut] = Field(default_factory=list)


class TranscribeResponse(BaseModel):
    duration: float
    language: str
    provider: str
    model: str
    chunks_processed: int
    captions: List[CaptionSegmentOut]


def parse_cors_origins(raw: str) -> Tuple[List[str], Optional[str]]:
    """
    Parse ALLOWED_ORIGINS into exact origin list and optional regex for wildcards
    (e.g. 'http://localhost:5173,https://*.vercel.app' or '*').
    """
    raw_val = (raw or "*").strip()
    if not raw_val or raw_val == "*":
        return ["*"], None

    exact_origins: List[str] = []
    regex_parts: List[str] = []
    for item in [p.strip().rstrip("/") for p in raw_val.split(",") if p.strip()]:
        if item == "*":
            return ["*"], None
        if "*" in item:
            escaped = re.escape(item).replace(r"\*", ".*")
            regex_parts.append(f"^{escaped}$")
        else:
            exact_origins.append(item)

    regex_str = "|".join(regex_parts) if regex_parts else None
    return exact_origins, regex_str


_allowed_origins, _allowed_origin_regex = parse_cors_origins(
    os.getenv("ALLOWED_ORIGINS", "*")
)

app = FastAPI(
    title="VaniScreen Studio API",
    description="Gemini + Groq powered Telugu speech transcription & Telugish/English caption API.",
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=_allowed_origin_regex,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root() -> dict[str, str]:
    """Root service metadata endpoint."""
    return {
        "service": "VaniScreen Studio API",
        "status": "ok",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    """Report backend readiness and which cloud transcription providers are configured."""
    cfg = get_runtime_config()
    gemini_ok = bool(cfg["gemini_api_key"])
    groq_ok = bool(cfg["groq_api_key"])
    available = [
        name for name, flag in (("gemini", gemini_ok), ("groq", groq_ok)) if flag
    ]
    return {
        "status": "ok",
        "service": "VaniScreen Studio",
        "gemini_enabled": gemini_ok,
        "groq_enabled": groq_ok,
        "providers_available": available,
        "gemini_model": cfg["gemini_model"],
        "groq_whisper_model": cfg["groq_whisper_model"],
    }


@app.post("/api/transliterate")
async def transliterate_text(body: TransliterateRequest) -> dict[str, str]:
    """Transliterate a Telugu string into readable English phonetic text."""
    return {
        "telugu": sanitize_telugu_text(body.telugu),
        "english": telugu_to_phonetic_english(body.telugu),
    }


@app.post("/api/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(
    file: UploadFile = File(...),
    provider: Optional[str] = Form(default=None),
    english_mode: Optional[str] = Form(default=None),
    provider_query: Optional[str] = Query(default=None, alias="provider"),
    english_mode_query: Optional[str] = Query(default=None, alias="english_mode"),
) -> TranscribeResponse:
    """
    Transcribe uploaded Telugu audio across its full duration using sequential
    13-19s pause-aligned audio chunks (or tail retry if single pass truncates),
    clamped strictly within [0.0, exact_duration].
    """
    selected_provider = (provider or provider_query or "auto").strip().lower()
    selected_english_mode = (
        english_mode or english_mode_query or "phonetic"
    ).strip().lower()

    if selected_provider not in VALID_PROVIDERS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid provider '{selected_provider}'. "
                f"Allowed values: auto, gemini, groq."
            ),
        )
    if selected_english_mode not in VALID_ENGLISH_MODES:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid english_mode '{selected_english_mode}'. "
                f"Allowed values: phonetic, meaning."
            ),
        )

    cfg = get_runtime_config()
    has_gemini = bool(cfg["gemini_api_key"])
    has_groq = bool(cfg["groq_api_key"])

    if selected_provider == "gemini" and not has_gemini:
        raise HTTPException(
            status_code=400,
            detail="GEMINI_API_KEY is missing in backend/.env.",
        )
    if selected_provider == "groq" and not has_groq:
        raise HTTPException(
            status_code=400,
            detail="GROQ_API_KEY is missing in backend/.env.",
        )
    if selected_provider == "auto" and not has_gemini and not has_groq:
        raise HTTPException(
            status_code=400,
            detail=(
                "No transcription API key configured. Set GEMINI_API_KEY and/or "
                "GROQ_API_KEY in backend/.env to transcribe Telugu audio."
            ),
        )

    original_name = file.filename or "audio.wav"
    ext = Path(original_name).suffix.lower() or ".wav"
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported audio extension '{ext}'. "
                f"Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
            ),
        )

    job_id = uuid.uuid4().hex
    temp_path = TEMP_UPLOADS_DIR / f"{job_id}{ext}"
    chunk_records: List[Dict[str, Any]] = []
    tail_chunk_path: Optional[Path] = None

    try:
        contents = await file.read()
        if not contents:
            raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
        temp_path.write_bytes(contents)

        measured_duration = await run_in_threadpool(measure_audio_duration, temp_path)
        waveform, decoded_duration = await run_in_threadpool(
            decode_audio_to_16khz_mono, temp_path
        )
        exact_duration = measured_duration if measured_duration > 0 else decoded_duration
        if exact_duration <= 0 or len(waveform) == 0:
            raise HTTPException(
                status_code=422,
                detail="Could not determine valid audio duration from uploaded file.",
            )

        chunk_records = await run_in_threadpool(
            create_audio_chunks, waveform, exact_duration, f"{job_id}_chunk"
        )
        logger.info(
            "Transcribe start: file=%s, audio_duration=%.3fs, provider=%s, chunks=%d (%s)",
            original_name,
            exact_duration,
            selected_provider,
            len(chunk_records),
            ", ".join(
                f"[{c['offset']:.3f}s-{min(exact_duration, c['offset'] + c['duration']):.3f}s]"
                for c in chunk_records
            ),
        )

        attempts: List[str] = []
        if selected_provider == "gemini":
            attempts = ["gemini"]
        elif selected_provider == "groq":
            attempts = ["groq"]
        else:
            if has_gemini:
                attempts.append("gemini")
            if has_groq:
                attempts.append("groq")

        all_shifted_segments: List[dict] = []
        all_errors: List[str] = []
        failed_chunks: List[str] = []
        providers_used: List[str] = []
        models_used: List[str] = []
        chunks_processed = 0

        for chunk in chunk_records:
            if chunk["rms"] < 0.0005:
                logger.info(
                    "Chunk %d/%d [%.3fs-%.3fs] skipped (pure silence rms=%.6f).",
                    chunk["index"],
                    len(chunk_records),
                    chunk["offset"],
                    min(exact_duration, chunk["offset"] + chunk["duration"]),
                    chunk["rms"],
                )
                chunks_processed += 1
                continue

            prov, model_name, raw_caps, chunk_errs = await _transcribe_single_window(
                chunk["path"],
                "audio/wav",
                chunk["duration"],
                chunk["rms"],
                attempts,
                cfg,
            )
            all_errors.extend(chunk_errs)
            chunks_processed += 1

            if not prov:
                msg = (
                    f"Chunk {chunk['index']}/{len(chunk_records)} "
                    f"[{chunk['offset']:.3f}s-{min(exact_duration, chunk['offset'] + chunk['duration']):.3f}s]: "
                    + " | ".join(chunk_errs)
                )
                logger.warning("Chunk failed across providers: %s", msg)
                failed_chunks.append(msg)
                continue

            providers_used.append(prov)
            models_used.append(model_name)
            shifted = _offset_and_clamp_chunk_segments(
                raw_caps,
                offset=chunk["offset"],
                chunk_duration=chunk["duration"],
                total_duration=exact_duration,
            )
            all_shifted_segments.extend(shifted)
            chunk_last_end = max((s["end"] for s in shifted), default=chunk["offset"])
            logger.info(
                "Chunk %d/%d [%.3fs-%.3fs] via %s -> %d segments (last_end=%.3fs)",
                chunk["index"],
                len(chunk_records),
                chunk["offset"],
                min(exact_duration, chunk["offset"] + chunk["duration"]),
                prov,
                len(shifted),
                chunk_last_end,
            )

        # Tail coverage guard: if single-chunk pass ended >=4.5s before end and tail has speech energy
        if len(chunk_records) == 1 and all_shifted_segments:
            first_pass_end = max(s["end"] for s in all_shifted_segments)
            gap_to_end = exact_duration - first_pass_end
            if gap_to_end >= 4.5:
                tail_start_sample = int(first_pass_end * TARGET_SAMPLE_RATE)
                tail_arr = waveform[tail_start_sample:]
                tail_rms = (
                    float(np.sqrt(np.mean(tail_arr * tail_arr)))
                    if len(tail_arr) > 0
                    else 0.0
                )
                if len(tail_arr) >= int(1.0 * TARGET_SAMPLE_RATE) and tail_rms >= 0.008:
                    tail_dur = round(len(tail_arr) / float(TARGET_SAMPLE_RATE), 3)
                    logger.info(
                        "Single pass ended early at %.3fs (audio_duration=%.3fs, tail_rms=%.4f); running tail recovery [%.3fs-%.3fs].",
                        first_pass_end,
                        exact_duration,
                        tail_rms,
                        first_pass_end,
                        exact_duration,
                    )
                    tail_chunk_path = TEMP_UPLOADS_DIR / f"{job_id}_tail.wav"
                    sf.write(
                        str(tail_chunk_path),
                        tail_arr,
                        TARGET_SAMPLE_RATE,
                        subtype="PCM_16",
                    )
                    t_prov, t_model, t_caps, t_errs = await _transcribe_single_window(
                        tail_chunk_path,
                        "audio/wav",
                        tail_dur,
                        tail_rms,
                        attempts,
                        cfg,
                    )
                    all_errors.extend(t_errs)
                    chunks_processed += 1
                    if t_prov:
                        providers_used.append(t_prov)
                        models_used.append(t_model)
                        tail_shifted = _offset_and_clamp_chunk_segments(
                            t_caps,
                            offset=first_pass_end,
                            chunk_duration=tail_dur,
                            total_duration=exact_duration,
                        )
                        all_shifted_segments.extend(tail_shifted)

        final_captions = finalize_captions(
            all_shifted_segments, exact_duration, english_mode=selected_english_mode
        )

        if not providers_used:
            raise HTTPException(
                status_code=502,
                detail="Transcription failed (" + " | ".join(all_errors) + ")",
            )
        if failed_chunks:
            raise HTTPException(
                status_code=502,
                detail="Incomplete transcription: " + " ; ".join(failed_chunks),
            )
        if not final_captions:
            raise HTTPException(
                status_code=422,
                detail="No intelligible Telugu speech detected across the audio duration.",
            )

        chosen_provider = providers_used[0]
        if len(set(providers_used)) > 1:
            chosen_provider = "+".join(dict.fromkeys(providers_used))
        chosen_model = "+".join(dict.fromkeys(models_used))
        final_end = final_captions[-1]["end"]

        logger.info(
            "Transcribe complete: audio_duration=%.3fs, chunks_processed=%d, provider=%s, captions=%d, final_end=%.3fs (coverage=%.1f%%)",
            exact_duration,
            chunks_processed,
            chosen_provider,
            len(final_captions),
            final_end,
            (final_end / exact_duration) * 100.0,
        )

        return TranscribeResponse(
            duration=exact_duration,
            language="te",
            provider=chosen_provider,
            model=chosen_model,
            chunks_processed=chunks_processed,
            captions=[CaptionSegmentOut(**cap) for cap in final_captions],
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Transcription error: %s", exc)
        raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}") from exc
    finally:
        await file.close()
        for p in [temp_path, tail_chunk_path, *(c["path"] for c in chunk_records)]:
            if p and p.exists():
                try:
                    p.unlink()
                except OSError as cleanup_exc:
                    logger.warning("Failed to delete temp file %s: %s", p, cleanup_exc)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
