import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CenterStage from "./components/CenterStage";
import LeftInspector from "./components/LeftInspector";
import TimelinePanel from "./components/TimelinePanel";
import TopBar from "./components/TopBar";
import {
  ALL_PRESETS,
  ASPECT_RATIOS,
  CHROMA_MODES,
  TEMPLATE_PRESETS,
} from "./constants/studioPresets";
import { DEMO_CAPTIONS, DEMO_DURATION } from "./data/demoProject";
import {
  ensureFontsLoaded,
  findActiveCaption,
  preloadStudioFonts,
  renderCaptionFrame,
} from "./utils/canvasRenderer";
import { createDemoAudioWavUrl } from "./utils/demoAudio";
import { transliterateTeluguOffline } from "./utils/teluguTranslit";
import {
  clampCaptionsToDuration,
  roundMs,
  syncWordsAfterTextEdit,
} from "./utils/timeFormat";
import {
  exportGreenScreenVideo,
  resumeAudioContextForElement,
  setMonitorMuted,
} from "./utils/videoExporter";

const ENV_API_BASE = (
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");

const IS_LOCAL_HOST =
  typeof window !== "undefined" &&
  ["localhost", "127.0.0.1"].includes(window.location.hostname);

const API_BASE = ENV_API_BASE || (IS_LOCAL_HOST ? "http://localhost:8000" : "");

export default function App() {
  const audioRef = useRef(null);
  const canvasRef = useRef(null);
  const abortControllerRef = useRef(null);
  const activeObjectUrlRef = useRef(null);
  const exportObjectUrlRef = useRef(null);

  // Audio & transcription state
  const [audioSrc, setAudioSrc] = useState("");
  const [audioName, setAudioName] = useState("demo-telugu-welcome.wav");
  const [audioFile, setAudioFile] = useState(null);
  const [audioDuration, setAudioDuration] = useState(DEMO_DURATION);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem("vaniscreen-theme");
      return saved === "bright" ? "bright" : "dark";
    } catch {
      return "dark";
    }
  });
  const [backendHealth, setBackendHealth] = useState(null);
  const [provider, setProvider] = useState("auto");
  const [englishMode, setEnglishMode] = useState("phonetic");
  const [captionLanguage, setCaptionLanguage] = useState("telugu");
  const [highlightActiveWord, setHighlightActiveWord] = useState(true);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem("vaniscreen-theme", theme);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "bright" : "dark"));
  }, []);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState("");
  const [activeProviderUsed, setActiveProviderUsed] = useState("");

  // Captions & styling state
  const [captions, setCaptions] = useState(() =>
    clampCaptionsToDuration(DEMO_CAPTIONS, DEMO_DURATION)
  );
  const [selectedPresetId, setSelectedPresetId] = useState("clean-editorial");
  const [animationId, setAnimationId] = useState("none");
  const [animationSpeed, setAnimationSpeed] = useState(1);
  const [animationIntensity, setAnimationIntensity] = useState(1);
  const [chromaId, setChromaId] = useState("green");
  const [aspectRatioId, setAspectRatioId] = useState("9:16");
  const [showSafeZones, setShowSafeZones] = useState(true);
  const [exportFps, setExportFps] = useState(30);
  const [muteMonitorOnExport, setMuteMonitorOnExport] = useState(false);

  const [teluguStyle, setTeluguStyle] = useState(
    () => ({ ...TEMPLATE_PRESETS["clean-editorial"].teluguStyle })
  );
  const [englishStyle, setEnglishStyle] = useState(
    () => ({ ...TEMPLATE_PRESETS["clean-editorial"].englishStyle })
  );
  const [containerStyle, setContainerStyle] = useState(
    () => ({ ...TEMPLATE_PRESETS["clean-editorial"].containerStyle })
  );
  const [fxStyle, setFxStyle] = useState(
    () => ({ ...(TEMPLATE_PRESETS["clean-editorial"].fx || {}) })
  );

  // Video export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportCurrentTime, setExportCurrentTime] = useState(0);
  const [exportResult, setExportResult] = useState(null);
  const [exportError, setExportError] = useState("");

  const aspectRatio = ASPECT_RATIOS[aspectRatioId] || ASPECT_RATIOS["9:16"];
  const chromaMode = CHROMA_MODES[chromaId] || CHROMA_MODES.green;

  const setManagedAudioUrl = useCallback((nextUrl) => {
    if (activeObjectUrlRef.current && activeObjectUrlRef.current.startsWith("blob:")) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
    }
    activeObjectUrlRef.current = nextUrl;
    setAudioSrc(nextUrl);
  }, []);

  const loadDemoProject = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const demoUrl = createDemoAudioWavUrl(DEMO_DURATION, DEMO_CAPTIONS);
    setManagedAudioUrl(demoUrl);
    setAudioFile(null);
    setAudioName("demo-telugu-welcome.wav");
    setAudioDuration(DEMO_DURATION);
    setCurrentTime(0);
    setIsPlaying(false);
    setIsDemoMode(true);
    setActiveProviderUsed("");
    setTranscribeError("");
    setExportError("");
    setCaptions(clampCaptionsToDuration(DEMO_CAPTIONS, DEMO_DURATION));
  }, [setManagedAudioUrl]);

  // Initial startup: check backend health, preload Google Fonts, load playable demo WAV
  useEffect(() => {
    preloadStudioFonts();
    loadDemoProject();

    const checkHealth = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/health`);
        if (res.ok) {
          setBackendHealth(await res.json());
        } else {
          setBackendHealth(null);
        }
      } catch {
        setBackendHealth(null);
      }
    };
    checkHealth();

    return () => {
      if (activeObjectUrlRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
      }
      if (exportObjectUrlRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(exportObjectUrlRef.current);
      }
    };
  }, [loadDemoProject]);

  // Render preview canvas whenever playback time, captions, or styles change
  const drawCurrentPreviewFrame = useCallback(
    (timeOverride) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) return;

      renderCaptionFrame(ctx, {
        width: aspectRatio.width,
        height: aspectRatio.height,
        chromaHex: chromaMode.hex,
        currentTime: timeOverride !== undefined ? timeOverride : currentTime,
        captions,
        captionLanguage,
        englishMode,
        highlightActiveWord,
        animationId,
        animationSpeed,
        animationIntensity,
        fx: fxStyle,
        teluguStyle,
        englishStyle,
        containerStyle,
        isPlaying,
        isExporting,
      });
    },
    [
      aspectRatio.width,
      aspectRatio.height,
      chromaMode.hex,
      currentTime,
      captions,
      captionLanguage,
      englishMode,
      highlightActiveWord,
      animationId,
      animationSpeed,
      animationIntensity,
      fxStyle,
      teluguStyle,
      englishStyle,
      containerStyle,
      isPlaying,
      isExporting,
    ]
  );

  useEffect(() => {
    let active = true;
    drawCurrentPreviewFrame();
    ensureFontsLoaded(teluguStyle, englishStyle, captionLanguage, fxStyle).then(() => {
      if (active) drawCurrentPreviewFrame();
    });
    return () => {
      active = false;
    };
  }, [drawCurrentPreviewFrame, teluguStyle, englishStyle, captionLanguage, fxStyle]);

  // Smooth requestAnimationFrame time sync while playing preview
  useEffect(() => {
    if (!isPlaying || isExporting) return;
    let rafId = null;

    const tick = () => {
      const el = audioRef.current;
      if (el) {
        const t = roundMs(el.currentTime);
        setCurrentTime(t);
        drawCurrentPreviewFrame(t);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isExporting, drawCurrentPreviewFrame]);

  // Helper to measure exact browser <audio> duration for any local File/URL
  const measureBrowserAudioDuration = useCallback((objectUrl) => {
    return new Promise((resolve) => {
      const probe = new Audio();
      probe.preload = "metadata";
      probe.onloadedmetadata = () => {
        const d =
          Number.isFinite(probe.duration) && probe.duration > 0
            ? roundMs(probe.duration)
            : 0;
        probe.src = "";
        resolve(d);
      };
      probe.onerror = () => resolve(0);
      probe.src = objectUrl;
    });
  }, []);

  const buildStarterCaptionsForDuration = useCallback((duration) => {
    const d = roundMs(Math.max(1, duration));
    const segLen = Math.min(3.0, roundMs(d / 3));
    const midStart = roundMs(segLen);
    const midEnd = roundMs(Math.min(d, segLen * 2));
    const starter = [
      {
        id: 1,
        start: 0.0,
        end: segLen,
        telugu: "నమస్కారం, ఇది ఆఫ్‌లైన్ స్టార్టర్ క్యాప్షన్.",
        english: "Namaskaaram, idi offline starter caption.",
        english_phonetic: "Namaskaaram, idi offline starter caption.",
        english_meaning: "Hello, this is an offline starter caption.",
      },
    ];
    if (midEnd - midStart >= 0.4) {
      starter.push({
        id: 2,
        start: midStart,
        end: midEnd,
        telugu: "మీరు ఇక్కడ తెలుగు మరియు ఇంగ్లీష్ టెక్స్ట్ మార్చుకోవచ్చు.",
        english: "Meeru ikkada Telugu mariyu English text maarchukovachhu.",
        english_phonetic: "Meeru ikkada Telugu mariyu English text maarchukovachhu.",
        english_meaning: "You can edit Telugu and English text here.",
      });
    }
    if (d - midEnd >= 0.4) {
      starter.push({
        id: 3,
        start: midEnd,
        end: d,
        telugu: "ఎక్స్‌పోర్ట్ చేసిన వీడియో ఆడియో నిడివితో ఖచ్చితంగా సరిపోలుతుంది.",
        english: "Export chesina video audio nidivitho khachitangaa saripoluthundi.",
        english_phonetic:
          "Export chesina video audio nidivitho khachitangaa saripoluthundi.",
        english_meaning:
          "Exported video matches your audio duration exactly.",
      });
    }
    return clampCaptionsToDuration(starter, d);
  }, []);

  const runBackendTranscription = useCallback(
    async (file, browserMeasuredDuration, providerOverride, modeOverride) => {
      setIsTranscribing(true);
      setTranscribeError("");
      setActiveProviderUsed("");

      if (!API_BASE) {
        setTranscribeError(
          "Backend API URL is not configured. Set VITE_API_BASE_URL in Vercel Environment Variables to your deployed FastAPI URL (or run locally on http://localhost:8000)."
        );
        setIsTranscribing(false);
        return;
      }

      const activeProvider = providerOverride || provider;
      const activeMode = modeOverride || englishMode;

      const formData = new FormData();
      formData.append("file", file);
      formData.append("provider", activeProvider);
      formData.append("english_mode", activeMode);

      try {
        const response = await fetch(`${API_BASE}/api/transcribe`, {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const errPayload = await response.json().catch(() => ({}));
          throw new Error(
            errPayload.detail || `Backend returned status ${response.status}`
          );
        }

        const data = await response.json();
        const exactDuration =
          browserMeasuredDuration > 0
            ? browserMeasuredDuration
            : roundMs(Number(data.duration) || 0);

        if (exactDuration > 0) {
          setAudioDuration(exactDuration);
        }
        setActiveProviderUsed(data.provider || activeProvider);

        const clamped = clampCaptionsToDuration(data.captions || [], exactDuration);
        setCaptions(clamped);

        if (clamped.length === 0) {
          setTranscribeError(
            "No Telugu speech segments detected in this audio. You can add manual segments below."
          );
        }
      } catch (err) {
        setTranscribeError(err.message);
      } finally {
        setIsTranscribing(false);
      }
    },
    [provider, englishMode]
  );

  const handleAudioFileSelected = async (file) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setExportResult(null);
    setExportError("");

    const objectUrl = URL.createObjectURL(file);
    setManagedAudioUrl(objectUrl);
    setAudioFile(file);
    setAudioName(file.name);
    setIsDemoMode(false);

    const exactDuration = await measureBrowserAudioDuration(objectUrl);
    if (exactDuration > 0) {
      setAudioDuration(exactDuration);
      setCaptions([]);
    }

    await runBackendTranscription(file, exactDuration);
  };

  const handleAudioMetadata = () => {
    const el = audioRef.current;
    if (!el) return;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      const exact = roundMs(el.duration);
      setAudioDuration(exact);
      setCaptions((prev) => clampCaptionsToDuration(prev, exact));
    }
  };

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioSrc || isExporting) return;

    await resumeAudioContextForElement(el).catch(() => {});
    if (el.paused) {
      if (el.currentTime >= audioDuration - 0.02) {
        el.currentTime = 0;
      }
      await el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (seconds) => {
    const el = audioRef.current;
    const clamped = roundMs(Math.max(0, Math.min(seconds, audioDuration)));
    setCurrentTime(clamped);
    if (el) {
      el.currentTime = clamped;
    }
    drawCurrentPreviewFrame(clamped);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current) {
      setMonitorMuted(audioRef.current, nextMuted);
    }
  };

  const handleApplyPreset = (presetId) => {
    const preset = ALL_PRESETS[presetId];
    if (!preset) return;
    setSelectedPresetId(presetId);
    setTeluguStyle({ ...preset.teluguStyle });
    setEnglishStyle({ ...preset.englishStyle });
    setContainerStyle({ ...preset.containerStyle });
    setFxStyle({ ...(preset.fx || {}) });
    setAnimationId(preset.animationId || "none");
    setAnimationSpeed(1);
    setAnimationIntensity(1);
    if (preset.forceHighlight) {
      setHighlightActiveWord(true);
    }
  };

  const handleTeluguStyleChange = useCallback((patch) => {
    setTeluguStyle((prev) => ({ ...prev, ...patch }));
    if (typeof patch.color === "string") {
      setFxStyle((prev) => (prev.gradientColors ? { ...prev, gradientColors: null } : prev));
    }
  }, []);

  const handleEnglishStyleChange = useCallback((patch) => {
    setEnglishStyle((prev) => ({ ...prev, ...patch }));
    if (typeof patch.color === "string") {
      setFxStyle((prev) => (prev.gradientColors ? { ...prev, gradientColors: null } : prev));
    }
  }, []);

  const handleHighlightColorPick = useCallback((safeHex, lineTarget = "both") => {
    if (lineTarget === "telugu" || lineTarget === "both") {
      setTeluguStyle((prev) => ({ ...prev, highlightColor: safeHex }));
    }
    if (lineTarget === "english" || lineTarget === "both") {
      setEnglishStyle((prev) => ({ ...prev, highlightColor: safeHex }));
    }
    setFxStyle((prev) => ({
      ...prev,
      highlightBgColor: safeHex,
      underlineColor: safeHex,
      glowColor: prev.glowBlur > 0 ? safeHex : prev.glowColor,
    }));
    setContainerStyle((prev) => ({
      ...prev,
      accentColor: safeHex,
      dividerColor: safeHex,
    }));
  }, []);

  const handleUpdateCaption = (id, patch) => {
    setCaptions((prev) =>
      clampCaptionsToDuration(
        prev.map((cap) => {
          if (cap.id !== id) return cap;
          const nextCap = { ...cap, ...patch };
          if (typeof patch.telugu === "string") {
            nextCap.words = syncWordsAfterTextEdit(nextCap, "telugu", patch.telugu);
          } else if (typeof patch.english === "string") {
            nextCap.words = syncWordsAfterTextEdit(nextCap, "english", patch.english);
          }
          return nextCap;
        }),
        audioDuration
      )
    );
  };

  const handleSplitCaption = (id) => {
    setCaptions((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      if (target.end - target.start < 0.3) return prev;

      const splitPoint =
        currentTime > target.start + 0.1 && currentTime < target.end - 0.1
          ? roundMs(currentTime)
          : roundMs((target.start + target.end) / 2);

      const words = Array.isArray(target.words) ? target.words : [];
      const firstWords = words.filter((w) => w.start < splitPoint);
      const secondWords = words.filter((w) => w.start >= splitPoint);

      const firstHalf = {
        ...target,
        end: splitPoint,
        ...(words.length > 0
          ? {
              words: firstWords,
              telugu: firstWords.map((w) => w.word).join(" ") || target.telugu,
              english: firstWords.map((w) => w.english).join(" ") || target.english,
            }
          : {}),
      };
      const secondHalf = {
        ...target,
        id: target.id + 1000,
        start: splitPoint,
        ...(words.length > 0
          ? {
              words: secondWords,
              telugu: secondWords.map((w) => w.word).join(" ") || target.telugu,
              english: secondWords.map((w) => w.english).join(" ") || target.english,
            }
          : {}),
      };

      const next = [...prev.slice(0, idx), firstHalf, secondHalf, ...prev.slice(idx + 1)];
      return clampCaptionsToDuration(next, audioDuration);
    });
  };

  const handleDeleteCaption = (id) => {
    setCaptions((prev) =>
      clampCaptionsToDuration(
        prev.filter((cap) => cap.id !== id),
        audioDuration
      )
    );
  };

  const handleAddCaption = () => {
    if (audioDuration <= 0.2) return;
    setCaptions((prev) => {
      const sorted = [...prev].sort((a, b) => a.start - b.start);
      let start = roundMs(Math.min(currentTime, Math.max(0, audioDuration - 0.5)));
      let end = roundMs(Math.min(audioDuration, start + 2.5));

      if (sorted.length > 0 && currentTime === 0) {
        const lastEnd = sorted[sorted.length - 1].end;
        if (lastEnd < audioDuration - 0.25) {
          start = roundMs(lastEnd);
          end = roundMs(Math.min(audioDuration, start + 2.5));
        }
      }
      if (end - start < 0.2) {
        start = roundMs(Math.max(0, audioDuration - 1.0));
        end = roundMs(audioDuration);
      }

      const added = {
        id: Date.now(),
        start,
        end,
        telugu: "కొత్త తెలుగు క్యాప్షన్",
        english: "Kottha Telugu caption",
      };
      return clampCaptionsToDuration([...sorted, added], audioDuration);
    });
  };

  const handleAutoTransliterate = async (id, teluguText) => {
    if (!teluguText?.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/api/transliterate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telugu: teluguText }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.english) {
          handleUpdateCaption(id, {
            english_phonetic: data.english,
            english: data.english,
          });
          return;
        }
      }
    } catch {
      // Fall back cleanly to offline Telugu transliteration
    }
    const fallbackEng = transliterateTeluguOffline(teluguText);
    handleUpdateCaption(id, {
      english_phonetic: fallbackEng,
      english: fallbackEng,
    });
  };

  const handleStartExport = async () => {
    if (!audioRef.current || !canvasRef.current || audioDuration <= 0) return;

    if (exportObjectUrlRef.current?.startsWith("blob:")) {
      URL.revokeObjectURL(exportObjectUrlRef.current);
      exportObjectUrlRef.current = null;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress(0);
    setExportCurrentTime(0);
    setExportError("");
    setExportResult(null);

    try {
      const result = await exportGreenScreenVideo({
        audioElement: audioRef.current,
        canvasElement: canvasRef.current,
        duration: audioDuration,
        captions,
        fps: exportFps,
        muteMonitor: muteMonitorOnExport,
        fileNamePrefix: audioName,
        renderSettings: {
          chromaId: chromaMode.id,
          chromaHex: chromaMode.hex,
          captionLanguage,
          englishMode,
          highlightActiveWord,
          animationId,
          animationSpeed,
          animationIntensity,
          fx: fxStyle,
          teluguStyle,
          englishStyle,
          containerStyle,
        },
        abortSignal: controller.signal,
        onProgress: (pct, t) => {
          setExportProgress(pct);
          setExportCurrentTime(t);
          setCurrentTime(t);
        },
      });

      exportObjectUrlRef.current = result.url;
      setExportResult(result);
      setMonitorMuted(audioRef.current, isMuted);

      // Trigger immediate browser download
      const anchor = document.createElement("a");
      anchor.href = result.url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      if (err?.name !== "AbortError") {
        setExportError(err?.message || "Video export failed.");
      }
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
  };

  const activeCaption = useMemo(
    () => findActiveCaption(captions, currentTime, englishMode),
    [captions, currentTime, englishMode]
  );

  return (
    <div className="min-h-dvh lg:h-dvh flex flex-col bg-[var(--studio-bg)] text-[var(--studio-text)] lg:overflow-hidden transition-colors">
      {/* Hidden backing <audio> element driven for preview & exact-duration Web Audio capture */}
      <audio
        ref={audioRef}
        src={audioSrc || undefined}
        preload="metadata"
        onLoadedMetadata={handleAudioMetadata}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(audioDuration);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        className="hidden"
      />

      <TopBar
        audioName={audioName}
        audioDuration={audioDuration}
        isDemoMode={isDemoMode}
        backendHealth={backendHealth}
        activeProviderUsed={activeProviderUsed}
        onLoadDemo={loadDemoProject}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <LeftInspector
          audioName={audioName}
          audioDuration={audioDuration}
          isDemoMode={isDemoMode}
          isTranscribing={isTranscribing}
          transcribeError={transcribeError}
          backendHealth={backendHealth}
          provider={provider}
          onProviderChange={setProvider}
          englishMode={englishMode}
          onEnglishModeChange={setEnglishMode}
          captionLanguage={captionLanguage}
          onCaptionLanguageChange={setCaptionLanguage}
          highlightActiveWord={highlightActiveWord}
          onToggleHighlightActiveWord={setHighlightActiveWord}
          onAudioFileSelected={handleAudioFileSelected}
          onRetranscribe={() => {
            if (audioFile) {
              runBackendTranscription(audioFile, audioDuration, provider, englishMode);
            }
          }}
          onUseOfflineFallback={() => {
            setCaptions(buildStarterCaptionsForDuration(audioDuration));
            setTranscribeError("");
          }}
          selectedPresetId={selectedPresetId}
          onApplyPreset={handleApplyPreset}
          animationId={animationId}
          onAnimationChange={setAnimationId}
          animationSpeed={animationSpeed}
          onAnimationSpeedChange={setAnimationSpeed}
          animationIntensity={animationIntensity}
          onAnimationIntensityChange={setAnimationIntensity}
          chromaId={chromaId}
          onChromaChange={setChromaId}
          aspectRatioId={aspectRatioId}
          onAspectRatioChange={setAspectRatioId}
          showSafeZones={showSafeZones}
          onToggleSafeZones={() => setShowSafeZones((v) => !v)}
          exportFps={exportFps}
          onExportFpsChange={setExportFps}
          muteMonitorOnExport={muteMonitorOnExport}
          onToggleMuteMonitorOnExport={setMuteMonitorOnExport}
          teluguStyle={teluguStyle}
          onTeluguStyleChange={handleTeluguStyleChange}
          englishStyle={englishStyle}
          onEnglishStyleChange={handleEnglishStyleChange}
          containerStyle={containerStyle}
          onContainerStyleChange={(patch) =>
            setContainerStyle((prev) => ({ ...prev, ...patch }))
          }
          fxStyle={fxStyle}
          onFxStyleChange={(patch) =>
            setFxStyle((prev) => ({ ...prev, ...patch }))
          }
          onHighlightColorPick={handleHighlightColorPick}
        />

        <CenterStage
          canvasRef={canvasRef}
          aspectRatio={aspectRatio}
          chromaMode={chromaMode}
          captionLanguage={captionLanguage}
          englishMode={englishMode}
          showSafeZones={showSafeZones}
          captions={captions}
          activeCaptionId={activeCaption?.id ?? null}
          currentTime={currentTime}
          audioDuration={audioDuration}
          isPlaying={isPlaying}
          isMuted={isMuted}
          hasAudio={Boolean(audioSrc)}
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportCurrentTime={exportCurrentTime}
          exportResult={exportResult}
          exportError={exportError}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onToggleMute={handleToggleMute}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
          onSelectSegment={(cap) => handleSeek(cap.start)}
        />

        <TimelinePanel
          captions={captions}
          activeCaptionId={activeCaption?.id ?? null}
          captionLanguage={captionLanguage}
          englishMode={englishMode}
          audioDuration={audioDuration}
          currentTime={currentTime}
          hasAudio={Boolean(audioSrc)}
          onSeekTo={handleSeek}
          onUpdateCaption={handleUpdateCaption}
          onSplitCaption={handleSplitCaption}
          onDeleteCaption={handleDeleteCaption}
          onAddCaption={handleAddCaption}
          onAutoTransliterate={handleAutoTransliterate}
          teluguStyle={teluguStyle}
          onTeluguStyleChange={handleTeluguStyleChange}
          englishStyle={englishStyle}
          onEnglishStyleChange={handleEnglishStyleChange}
          containerStyle={containerStyle}
          onContainerStyleChange={(patch) =>
            setContainerStyle((prev) => ({ ...prev, ...patch }))
          }
          fxStyle={fxStyle}
          onFxStyleChange={(patch) =>
            setFxStyle((prev) => ({ ...prev, ...patch }))
          }
          onHighlightColorPick={handleHighlightColorPick}
          animationId={animationId}
          onAnimationChange={setAnimationId}
          animationSpeed={animationSpeed}
          onAnimationSpeedChange={setAnimationSpeed}
          animationIntensity={animationIntensity}
          onAnimationIntensityChange={setAnimationIntensity}
        />
      </div>
    </div>
  );
}
