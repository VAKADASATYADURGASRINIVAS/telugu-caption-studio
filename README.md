# VaniScreen Studio

Editorial Telugu (`తెలుగు`) & English caption studio with exact-audio-length solid chroma-key (`#00FF00` Green Screen / `#0000FF` Blue Screen) video rendering for video editors (Premiere Pro, DaVinci Resolve, CapCut, VN).

## Architecture

- **`backend/`** — Python FastAPI service (`main.py`) on port `8000`:
  - Reads `GEMINI_API_KEY`, `GROQ_API_KEY`, and `ALLOWED_ORIGINS` via `os.getenv(...)` (with `python-dotenv` loading `backend/.env` locally; see `backend/.env.example`).
  - `POST /api/transcribe` — Accepts `file` + `provider` (`"auto"`, `"gemini"`, `"groq"`) + `english_mode` (`"phonetic"`, `"meaning"`). Decodes audio cleanly, chunks tracks `> 18s` into sequential pause-aligned `13–19s` windows, enforces native Telugu Unicode script (`తెలుగు`, U+0C00–U+0C7F), returns both `english_phonetic` and `english_meaning`, clamps all segment & word timings within `[0.0, duration]`, and deletes temporary files in `temp_uploads/`.
  - `POST /api/transliterate` — Instant Telugu script to phonetic English endpoint.
  - `GET /api/health` — Reports configured transcription providers (`gemini_enabled`, `groq_enabled`).
- **`frontend/`** — React + Vite + Tailwind CSS editorial studio:
  - Asymmetric 3-pane workspace (`LeftInspector`, `CenterStage`, `TimelinePanel`).
  - **Caption Script Mode**: `Telugu Only`, `English Only`, or `Both (Telugu + English)`, plus `Phonetic (Telugish)` vs `English Meaning` live toggle.
  - **6 Trending Styles**, **10 Studio Templates**, **12 Telugu + 12 English Google Fonts**, chroma-safe color guards, and granular text/container style controls.
  - Exact-duration Web Audio API (`AudioContext` -> `createMediaElementSource` -> `createMediaStreamDestination`) + `canvas.captureStream()` `MediaRecorder` exporter (`videoExporter.js`).
  - Built-in Demo / Offline mode with synthesized playable WAV audio.

## Local Quick Start

### 1. Backend (`port 8000`)

```powershell
cd telugu-caption-studio\backend
copy .env.example .env
# Add GEMINI_API_KEY and/or GROQ_API_KEY in backend\.env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Frontend (`port 5173`)

```powershell
cd telugu-caption-studio\frontend
copy .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` in Chrome/Edge.

## Vercel Deployment Checklist (`frontend/`)

1. Import `VAKADASATYADURGASRINIVAS/telugu-caption-studio` in **Vercel** and set **Root Directory** to `frontend`.
2. In Vercel **Settings → Environment Variables**, add:
   - `VITE_API_BASE_URL` = your deployed FastAPI backend base URL (e.g. `https://your-backend.onrender.com`, no trailing slash).
3. On your FastAPI backend host (Render / Railway / Fly.io), set:
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY`
   - `ALLOWED_ORIGINS=https://*.vercel.app,https://your-custom-domain.com`
4. Trigger a production deployment on Vercel (`frontend/vercel.json` handles Vite build & SPA rewrites).
