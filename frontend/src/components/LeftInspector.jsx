import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Eye,
  Film,
  Languages,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Type,
  Upload,
  X,
} from "lucide-react";
import {
  ANIMATION_MODES,
  ASPECT_RATIOS,
  CHROMA_MODES,
  ORDERED_PRESETS,
  PRESET_CATEGORIES,
  sanitizeChromaSafeColor,
} from "../constants/studioPresets";
import { formatTimecode } from "../utils/timeFormat";
import CaptionStyleControls from "./CaptionStyleControls";

const CAPTION_SCRIPT_OPTIONS = [
  { id: "telugu", label: "Telugu Only", short: "తెలుగు" },
  { id: "english", label: "English Only", short: "English" },
  { id: "both", label: "Both (Telugu + English)", short: "Dual" },
];

const INSPECTOR_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "presets", label: "Presets" },
  { id: "animation", label: "Motion" },
  { id: "fonts", label: "Fonts" },
];

export default function LeftInspector({
  audioName,
  audioDuration,
  isDemoMode,
  isTranscribing,
  transcribeError,
  backendHealth,
  provider,
  onProviderChange,
  englishMode,
  onEnglishModeChange,
  captionLanguage,
  onCaptionLanguageChange,
  highlightActiveWord,
  onToggleHighlightActiveWord,
  onAudioFileSelected,
  onRetranscribe,
  onUseOfflineFallback,
  selectedPresetId,
  onApplyPreset,
  animationId,
  onAnimationChange,
  animationSpeed,
  onAnimationSpeedChange,
  animationIntensity,
  onAnimationIntensityChange,
  chromaId,
  onChromaChange,
  aspectRatioId,
  onAspectRatioChange,
  showSafeZones,
  onToggleSafeZones,
  exportFps,
  onExportFpsChange,
  muteMonitorOnExport,
  onToggleMuteMonitorOnExport,
  teluguStyle,
  onTeluguStyleChange,
  englishStyle,
  onEnglishStyleChange,
  containerStyle,
  onContainerStyleChange,
  fxStyle,
  onFxStyleChange,
  onHighlightColorPick,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");
  const [presetCategory, setPresetCategory] = useState("all");
  const [presetQuery, setPresetQuery] = useState("");

  const handleFiles = (files) => {
    const file = files?.[0];
    if (file) {
      onAudioFileSelected(file);
    }
  };

  const filteredPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    return ORDERED_PRESETS.filter((preset) => {
      if (presetCategory !== "all" && preset.category !== presetCategory) {
        return false;
      }
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        (preset.tagline || "").toLowerCase().includes(q) ||
        (preset.badge || "").toLowerCase().includes(q)
      );
    });
  }, [presetCategory, presetQuery]);

  const activeAnimMeta = useMemo(
    () => ANIMATION_MODES.find((a) => a.id === animationId) || ANIMATION_MODES[0],
    [animationId]
  );

  const geminiEnabled = Boolean(backendHealth?.gemini_enabled);
  const groqEnabled = Boolean(backendHealth?.groq_enabled);

  const showPresets = activeCategory === "all" || activeCategory === "presets";
  const showMotionGrid = activeCategory === "animation";

  return (
    <aside className="w-full lg:w-[364px] xl:w-[384px] shrink-0 bg-[var(--studio-panel)] border-b lg:border-b-0 lg:border-r border-[var(--studio-border)] overflow-y-auto divide-y divide-[var(--studio-border)] transition-colors">
      {/* 1. Audio Source Uploader & Provider Selection */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
            Audio Source
          </h2>
          {audioDuration > 0 && (
            <span className="text-[11px] font-mono text-[#10B981] tabular-nums">
              {formatTimecode(audioDuration)}
            </span>
          )}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-lg border border-dashed p-3.5 cursor-pointer transition-colors ${
            isDragging
              ? "border-[#EAB308] bg-[var(--studio-accent-tint)]"
              : "border-[var(--studio-border-strong)] bg-[var(--studio-surface-soft)] hover:border-[#EAB308]/60 hover:bg-[var(--studio-surface-hover)]"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.m4a,.ogg,.aac,.flac,.webm,audio/*"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] flex items-center justify-center shrink-0">
              {isTranscribing ? (
                <Loader2 className="w-4 h-4 text-[var(--studio-accent-text)] animate-spin" />
              ) : (
                <Upload className="w-4 h-4 text-[var(--studio-accent-text)]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[var(--studio-text)] truncate">
                {isTranscribing
                  ? "Transcribing Telugu audio..."
                  : audioName || "Drop Telugu audio here"}
              </p>
              <p className="text-[11px] text-[var(--studio-muted)] mt-0.5">
                .mp3, .wav, .m4a, .ogg
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={provider}
            onChange={(e) => onProviderChange(e.target.value)}
            className="flex-1 bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
            aria-label="Transcription Provider"
          >
            <option value="auto">Provider: Auto (Gemini → Groq)</option>
            <option value="gemini">Provider: Gemini</option>
            <option value="groq">Provider: Groq (Whisper + LLM)</option>
          </select>

          {!isDemoMode && (
            <button
              type="button"
              disabled={isTranscribing}
              onClick={onRetranscribe}
              title="Re-run backend transcription"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-hover)] text-[var(--studio-text)] border border-[var(--studio-border)] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTranscribing ? "animate-spin" : ""}`} />
              Re-sync
            </button>
          )}
        </div>

        {backendHealth && (
          <div className="flex items-center gap-2.5 text-[10px] text-[var(--studio-muted)]">
            <span className="inline-flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  geminiEnabled ? "bg-[#10B981]" : "bg-[var(--studio-border-strong)]"
                }`}
              />
              Gemini {geminiEnabled ? "ready" : "unset"}
            </span>
            <span className="text-[var(--studio-border-strong)]">•</span>
            <span className="inline-flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  groqEnabled ? "bg-[#10B981]" : "bg-[var(--studio-border-strong)]"
                }`}
              />
              Groq {groqEnabled ? "ready" : "unset"}
            </span>
          </div>
        )}

        {transcribeError && (
          <div className="rounded-md bg-[var(--studio-surface)] border border-[#F59E0B]/40 p-2.5 text-xs space-y-1.5">
            <div className="flex items-start gap-2 text-[var(--studio-accent-text)]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-snug">{transcribeError}</p>
            </div>
            <button
              type="button"
              onClick={onUseOfflineFallback}
              className="text-[11px] font-medium text-[var(--studio-accent-text)] hover:underline"
            >
              Populate offline starter captions for this audio →
            </button>
          </div>
        )}
      </section>

      {/* 2. Caption Script Mode & English Format */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
            <Languages className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
            Caption Script Mode
          </h2>
          <span className="text-[10px] text-[var(--studio-muted)]">Live switch</span>
        </div>

        <div
          className="grid grid-cols-1 gap-1.5"
          role="radiogroup"
          aria-label="Caption Script Mode"
        >
          {CAPTION_SCRIPT_OPTIONS.map((opt) => {
            const active = captionLanguage === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onCaptionLanguageChange(opt.id)}
                className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--studio-accent-tint)] border-[#EAB308]/75 text-[var(--studio-text)]"
                    : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-text)]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`text-[11px] font-mono ${
                    active ? "text-[var(--studio-accent-text)]" : "text-[var(--studio-muted)]"
                  }`}
                >
                  {opt.short}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5 pt-0.5">
          <span className="block text-[11px] text-[var(--studio-muted)]">English Line Format</span>
          <div className="grid grid-cols-2 p-0.5 rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)]">
            <button
              type="button"
              onClick={() => onEnglishModeChange("phonetic")}
              className={`py-1.5 rounded text-[11px] font-medium transition-colors ${
                englishMode === "phonetic"
                  ? "bg-[var(--studio-surface)] text-[var(--studio-accent-text)] shadow-sm"
                  : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
              }`}
            >
              Phonetic (Telugish)
            </button>
            <button
              type="button"
              onClick={() => onEnglishModeChange("meaning")}
              className={`py-1.5 rounded text-[11px] font-medium transition-colors ${
                englishMode === "meaning"
                  ? "bg-[var(--studio-surface)] text-[var(--studio-accent-text)] shadow-sm"
                  : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
              }`}
            >
              English Meaning
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between text-[11px] text-[var(--studio-muted)] cursor-pointer select-none pt-0.5">
          <span>Highlight active spoken word</span>
          <input
            type="checkbox"
            checked={highlightActiveWord}
            onChange={(e) => onToggleHighlightActiveWord(e.target.checked)}
            className="accent-[#EAB308] rounded"
          />
        </label>
      </section>

      {/* 3. Studio Quick Browser Tabs + Searchable Presets (Starting Point Only) */}
      <section className="p-4 space-y-4">
        <div
          className="grid grid-cols-4 p-0.5 rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)]"
          role="tablist"
          aria-label="Inspector Quick View"
        >
          {INSPECTOR_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                className={`py-1.5 rounded text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-[var(--studio-surface)] text-[var(--studio-accent-text)] shadow-sm"
                    : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {showPresets && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
                Presets (Starting Style)
              </h2>
              <span className="text-[10px] text-[var(--studio-muted)]">
                {filteredPresets.length} styles
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={presetQuery}
                onChange={(e) => setPresetQuery(e.target.value)}
                placeholder="Search styles (MrBeast, Karaoke, Stairs...)"
                aria-label="Search caption presets"
                className="w-full bg-[var(--studio-input)] border border-[var(--studio-border)] focus:border-[#EAB308] rounded-md pl-8 pr-7 py-1.5 text-xs text-[var(--studio-text)] placeholder:text-[var(--studio-muted)]/70 focus:outline-none"
              />
              {presetQuery && (
                <button
                  type="button"
                  onClick={() => setPresetQuery("")}
                  aria-label="Clear preset search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {PRESET_CATEGORIES.map((cat) => {
                const active = presetCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPresetCategory(cat.id)}
                    className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                      active
                        ? "bg-[var(--studio-accent-tint)] border-[#EAB308]/70 text-[var(--studio-accent-text)]"
                        : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {filteredPresets.length === 0 ? (
              <p className="text-[11px] text-[var(--studio-muted)] py-3 text-center">
                No presets match "{presetQuery}".
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 max-h-[264px] overflow-y-auto pr-1">
                {filteredPresets.map((preset) => {
                  const active = selectedPresetId === preset.id;
                  const swatchColor = sanitizeChromaSafeColor(
                    preset.teluguStyle?.highlightColor || preset.teluguStyle?.color || "#FACC15",
                    "#FACC15"
                  );
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset.id)}
                      className={`text-left p-2 rounded-md border transition-colors ${
                        active
                          ? "bg-[var(--studio-surface)] border-[#F59E0B] text-[var(--studio-text)]"
                          : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-text)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-black/30"
                            style={{ backgroundColor: swatchColor }}
                          />
                          <span className="text-[11px] font-semibold truncate text-[var(--studio-text)]">
                            {preset.name}
                          </span>
                        </span>
                        {preset.badge && (
                          <span
                            className={`text-[9px] font-mono shrink-0 ${
                              active ? "text-[var(--studio-accent-text)]" : "text-[var(--studio-muted)]"
                            }`}
                          >
                            {preset.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[var(--studio-muted)] mt-0.5 line-clamp-1 leading-tight">
                        {preset.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {showMotionGrid && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
                Motion Presets
              </h2>
              <span className="text-[10px] font-mono text-[var(--studio-accent-text)]">
                {activeAnimMeta.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ANIMATION_MODES.map((anim) => {
                const selected = animationId === anim.id;
                return (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => onAnimationChange(anim.id)}
                    className={`text-left p-2 rounded-md border transition-colors ${
                      selected
                        ? "bg-[var(--studio-surface)] border-[#F59E0B] text-[var(--studio-text)]"
                        : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)]"
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-[var(--studio-text)] truncate">
                      {anim.label}
                    </div>
                    <div className="text-[10px] text-[var(--studio-muted)] line-clamp-1 mt-0.5">
                      {anim.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 4. Chroma Key & Frame Controls */}
      <section className="p-4 space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
          Chroma Key & Frame
        </h2>

        <div className="grid grid-cols-2 gap-1.5">
          {Object.values(CHROMA_MODES).map((mode) => {
            const selected = chromaId === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChromaChange(mode.id)}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors ${
                  selected
                    ? "bg-[var(--studio-surface)] border-[#EAB308] text-[var(--studio-text)]"
                    : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)]"
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-[var(--studio-border-strong)] shrink-0"
                  style={{ backgroundColor: mode.hex }}
                />
                <span className="truncate">{mode.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {Object.values(ASPECT_RATIOS).map((ar) => {
            const active = aspectRatioId === ar.id;
            return (
              <button
                key={ar.id}
                type="button"
                onClick={() => onAspectRatioChange(ar.id)}
                className={`py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--studio-accent-tint)] border-[#EAB308]/75 text-[var(--studio-accent-text)]"
                    : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                }`}
              >
                {ar.label.split(" ")[0]}
                <span className="block text-[9px] opacity-75">
                  {ar.id === "9:16" ? "Reels" : ar.id === "16:9" ? "YouTube" : "Square"}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={onToggleSafeZones}
            className={`flex-1 inline-flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
              showSafeZones
                ? "bg-[var(--studio-surface)] border-[var(--studio-border-strong)] text-[var(--studio-text)]"
                : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)]"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
              Safe-Zone Guides
            </span>
            <span
              className={`text-[10px] font-mono ${
                showSafeZones ? "text-[#10B981]" : "text-[var(--studio-muted)]"
              }`}
            >
              {showSafeZones ? "ON" : "OFF"}
            </span>
          </button>

          <select
            value={exportFps}
            onChange={(e) => onExportFpsChange(Number(e.target.value))}
            className="bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2 py-1.5 text-xs text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
            aria-label="Export frame rate"
          >
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>
        </div>

        <label className="flex items-center justify-between text-[11px] text-[var(--studio-muted)] cursor-pointer select-none">
          <span>Mute speaker monitoring while exporting</span>
          <input
            type="checkbox"
            checked={muteMonitorOnExport}
            onChange={(e) => onToggleMuteMonitorOnExport(e.target.checked)}
            className="accent-[#EAB308] rounded"
          />
        </label>
      </section>

      {/* 5. Always-Visible Typography, Highlight, Color, Position & Motion Controls */}
      <section className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
            Customize Typography & Colors
          </h2>
          <span className="text-[10px] text-[var(--studio-muted)]">Always live</span>
        </div>

        <CaptionStyleControls
          captionLanguage={captionLanguage}
          englishMode={englishMode}
          teluguStyle={teluguStyle}
          onTeluguStyleChange={onTeluguStyleChange}
          englishStyle={englishStyle}
          onEnglishStyleChange={onEnglishStyleChange}
          containerStyle={containerStyle}
          onContainerStyleChange={onContainerStyleChange}
          fxStyle={fxStyle}
          onFxStyleChange={onFxStyleChange}
          animationId={animationId}
          onAnimationChange={onAnimationChange}
          animationSpeed={animationSpeed}
          onAnimationSpeedChange={onAnimationSpeedChange}
          animationIntensity={animationIntensity}
          onAnimationIntensityChange={onAnimationIntensityChange}
          onHighlightColorPick={onHighlightColorPick}
          showFontCards={activeCategory === "fonts"}
        />
      </section>
    </aside>
  );
}
