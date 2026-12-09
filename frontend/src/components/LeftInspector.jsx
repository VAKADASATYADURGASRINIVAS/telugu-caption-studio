import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Box,
  Eye,
  Film,
  Flame,
  Languages,
  Layers,
  Loader2,
  Palette,
  RefreshCw,
  ShieldAlert,
  Type,
  Upload,
} from "lucide-react";
import {
  ASPECT_RATIOS,
  CHROMA_MODES,
  CONTAINER_COLOR_SWATCHES,
  CONTAINER_MODES,
  ENGLISH_FONTS,
  getFontMeta,
  getFontStack,
  isChromaRiskColor,
  QUICK_COLOR_SWATCHES,
  sanitizeChromaSafeColor,
  TELUGU_FONTS,
  TEMPLATE_PRESETS,
  TRENDING_PRESETS,
} from "../constants/studioPresets";
import { formatTimecode } from "../utils/timeFormat";

const CAPTION_SCRIPT_OPTIONS = [
  { id: "telugu", label: "Telugu Only", short: "తెలుగు" },
  { id: "english", label: "English Only", short: "English" },
  { id: "both", label: "Both (Telugu + English)", short: "Dual" },
];

const INSPECTOR_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "trending", label: "Trending" },
  { id: "templates", label: "Templates" },
  { id: "fonts", label: "Fonts" },
];

const ENGLISH_FONT_GROUPS = [
  { id: "Sans", label: "Sans / Editorial / Modern" },
  { id: "Serif", label: "Serif / Classic / Luxury" },
  { id: "Display", label: "Display / Bold / Script / Specialty" },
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
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");
  const [activeStyleTab, setActiveStyleTab] = useState("telugu");
  const [chromaGuardNotice, setChromaGuardNotice] = useState("");

  useEffect(() => {
    if (captionLanguage === "telugu") setActiveStyleTab("telugu");
    else if (captionLanguage === "english") setActiveStyleTab("english");
  }, [captionLanguage]);

  const activeTeluguFontMeta = getFontMeta(teluguStyle.fontFamily, true);
  const activeEnglishFontMeta = getFontMeta(englishStyle.fontFamily, false);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (file) {
      onAudioFileSelected(file);
    }
  };

  const guardColorInput = (hex, fallback, applyFn) => {
    if (isChromaRiskColor(hex)) {
      setChromaGuardNotice(
        "Pure chroma green (#00FF00) / blue (#0000FF) blocked to prevent keying holes."
      );
      applyFn(fallback);
      return;
    }
    setChromaGuardNotice("");
    applyFn(sanitizeChromaSafeColor(hex, fallback));
  };

  const geminiEnabled = Boolean(backendHealth?.gemini_enabled);
  const groqEnabled = Boolean(backendHealth?.groq_enabled);

  const showTrending = activeCategory === "all" || activeCategory === "trending";
  const showTemplates = activeCategory === "all" || activeCategory === "templates";
  const showFontsAndControls = activeCategory === "all" || activeCategory === "fonts";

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

      {/* 3. Studio Category Tabs + Trending + 10 Templates */}
      <section className="p-4 space-y-4">
        <div
          className="grid grid-cols-4 p-0.5 rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)]"
          role="tablist"
          aria-label="Inspector Categories"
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

        {showTrending && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
                Trending
              </h2>
              <span className="text-[10px] text-[var(--studio-muted)]">
                {Object.keys(TRENDING_PRESETS).length} styles
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {Object.values(TRENDING_PRESETS).map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className={`text-left p-2.5 rounded-md border transition-colors ${
                      active
                        ? "bg-[var(--studio-surface)] border-[#F59E0B] text-[var(--studio-text)]"
                        : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-text)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold truncate text-[var(--studio-text)]">
                        {preset.name}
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
                    <p className="text-[10px] text-[var(--studio-muted)] mt-1 line-clamp-1 leading-tight">
                      {preset.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showTemplates && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
                Studio Templates
              </h2>
              <span className="text-[10px] text-[var(--studio-muted)]">
                {Object.keys(TEMPLATE_PRESETS).length} presets
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-[292px] overflow-y-auto pr-1">
              {Object.values(TEMPLATE_PRESETS).map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className={`text-left p-2.5 rounded-md border transition-colors ${
                      active
                        ? "bg-[var(--studio-surface)] border-[#F59E0B] text-[var(--studio-text)]"
                        : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-text)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold truncate text-[var(--studio-text)]">
                        {preset.name}
                      </span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" />
                      )}
                    </div>
                    <p className="text-[10px] text-[var(--studio-muted)] mt-1 line-clamp-1 leading-tight">
                      {preset.tagline}
                    </p>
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

      {/* 5. Granular Typography & Container Box Controls */}
      {showFontsAndControls && (
        <section className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)] flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
              Typography & Style Controls
            </h2>
          </div>

          {chromaGuardNotice && (
            <div className="flex items-start gap-2 rounded-md bg-[var(--studio-surface)] border border-[#F59E0B]/45 p-2 text-[11px] text-[var(--studio-accent-text)]">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{chromaGuardNotice}</span>
            </div>
          )}

          {captionLanguage === "both" && (
            <div className="grid grid-cols-2 p-0.5 rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)]">
              <button
                type="button"
                onClick={() => setActiveStyleTab("telugu")}
                className={`py-1.5 rounded text-xs font-medium transition-colors ${
                  activeStyleTab === "telugu"
                    ? "bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-sm"
                    : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                }`}
              >
                తెలుగు Line
              </button>
              <button
                type="button"
                onClick={() => setActiveStyleTab("english")}
                className={`py-1.5 rounded text-xs font-medium transition-colors ${
                  activeStyleTab === "english"
                    ? "bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-sm"
                    : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                }`}
              >
                English Line
              </button>
            </div>
          )}

          {(captionLanguage === "telugu" ||
            (captionLanguage === "both" && activeStyleTab === "telugu")) && (
            <StyleControlBlock
              label="Telugu Script (తెలుగు)"
              previewSample="నమస్కారం తెలుగు"
              style={teluguStyle}
              fonts={TELUGU_FONTS}
              activeFontMeta={activeTeluguFontMeta}
              minSize={24}
              maxSize={96}
              onChange={onTeluguStyleChange}
              onGuardColor={guardColorInput}
              showFontCards={activeCategory === "fonts"}
              isEnglish={false}
            />
          )}

          {(captionLanguage === "english" ||
            (captionLanguage === "both" && activeStyleTab === "english")) && (
            <StyleControlBlock
              label={
                englishMode === "meaning"
                  ? "English Meaning"
                  : "English Phonetic (Telugish)"
              }
              previewSample="VaniScreen Studio"
              style={englishStyle}
              fonts={ENGLISH_FONTS}
              activeFontMeta={activeEnglishFontMeta}
              minSize={18}
              maxSize={76}
              onChange={onEnglishStyleChange}
              onGuardColor={guardColorInput}
              showFontCards={activeCategory === "fonts"}
              isEnglish={true}
            />
          )}

          <div className="pt-2 border-t border-[var(--studio-border)]">
            <ContainerControlBlock
              containerStyle={containerStyle}
              onChange={onContainerStyleChange}
              onGuardColor={guardColorInput}
            />
          </div>
        </section>
      )}
    </aside>
  );
}

function StyleControlBlock({
  label,
  previewSample,
  style,
  fonts,
  activeFontMeta,
  minSize,
  maxSize,
  onChange,
  onGuardColor,
  showFontCards,
  isEnglish,
}) {
  const [fontGroupFilter, setFontGroupFilter] = useState("All");

  const filteredGalleryFonts =
    !isEnglish || fontGroupFilter === "All"
      ? fonts
      : fonts.filter((f) => f.group === fontGroupFilter);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--studio-text)]">{label}</span>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={style.enabled}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="accent-[#EAB308]"
          />
          Visible
        </label>
      </div>

      {/* Font Family Dropdown with Live Font Rendering & Optgroups */}
      <div className="space-y-2">
        <label className="block text-[11px] text-[var(--studio-muted)]">
          Font Family ({fonts.length} curated faces)
        </label>
        <select
          value={style.fontFamily}
          onChange={(e) => {
            const nextFont = fonts.find((f) => f.id === e.target.value);
            const supportedWeight = nextFont?.weights.includes(style.fontWeight)
              ? style.fontWeight
              : nextFont?.weights[nextFont.weights.length - 1] || 400;
            onChange({ fontFamily: e.target.value, fontWeight: supportedWeight });
          }}
          style={{ fontFamily: getFontStack(style.fontFamily, !isEnglish) }}
          className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2.5 py-2 text-xs text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
        >
          {isEnglish
            ? ENGLISH_FONT_GROUPS.map((grp) => (
                <optgroup key={grp.id} label={grp.label}>
                  {fonts
                    .filter((f) => f.group === grp.id)
                    .map((font) => (
                      <option
                        key={font.id}
                        value={font.id}
                        style={{ fontFamily: font.fontStack }}
                      >
                        {font.label} — {font.category}
                      </option>
                    ))}
                </optgroup>
              ))
            : fonts.map((font) => (
                <option
                  key={font.id}
                  value={font.id}
                  style={{ fontFamily: font.fontStack }}
                >
                  {font.label} — {font.category}
                </option>
              ))}
        </select>

        {showFontCards && (
          <div className="space-y-2 pt-1">
            {isEnglish && (
              <div className="flex items-center gap-1">
                {["All", "Sans", "Serif", "Display"].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFontGroupFilter(g)}
                    className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
                      fontGroupFilter === g
                        ? "bg-[var(--studio-accent-tint)] text-[var(--studio-accent-text)]"
                        : "bg-[var(--studio-surface)] text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
              {filteredGalleryFonts.map((font) => {
                const selected = style.fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => {
                      const supportedWeight = font.weights.includes(style.fontWeight)
                        ? style.fontWeight
                        : font.weights[font.weights.length - 1] || 400;
                      onChange({ fontFamily: font.id, fontWeight: supportedWeight });
                    }}
                    className={`text-left p-2 rounded-md border transition-colors ${
                      selected
                        ? "bg-[var(--studio-surface)] border-[#F59E0B] text-[var(--studio-text)]"
                        : "bg-[var(--studio-input)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:border-[var(--studio-border-strong)]"
                    }`}
                  >
                    <div
                      className="text-xs text-[var(--studio-text)] truncate"
                      style={{ fontFamily: font.fontStack }}
                    >
                      {previewSample}
                    </div>
                    <div className="text-[10px] text-[var(--studio-muted)] truncate mt-0.5">
                      {font.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Font Size & Weight */}
      <div className="grid grid-cols-5 gap-2.5 items-end">
        <div className="col-span-3 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Size</span>
            <span className="font-mono text-[var(--studio-text)]">{style.fontSize}px</span>
          </div>
          <input
            type="range"
            min={minSize}
            max={maxSize}
            value={style.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="col-span-2 space-y-1">
          <label className="block text-[11px] text-[var(--studio-muted)]">Weight</label>
          <select
            value={style.fontWeight}
            onChange={(e) => onChange({ fontWeight: Number(e.target.value) })}
            className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2 py-1 text-xs text-[var(--studio-text)]"
          >
            {activeFontMeta.weights.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Line Height & Vertical Position */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Line Height</span>
            <span className="font-mono text-[var(--studio-text)]">
              {(Number(style.lineHeight) || 1.26).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.0}
            max={1.7}
            step={0.02}
            value={style.lineHeight ?? 1.26}
            onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Vertical Y</span>
            <span className="font-mono text-[var(--studio-text)]">{style.yPct}%</span>
          </div>
          <input
            type="range"
            min={12}
            max={93}
            step={1}
            value={style.yPct}
            onChange={(e) => onChange({ yPct: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      </div>

      {/* Letter Spacing & Word Spacing */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Letter Space</span>
            <span className="font-mono text-[var(--studio-text)]">
              {style.letterSpacing ?? 0}px
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={8}
            step={0.5}
            value={style.letterSpacing ?? 0}
            onChange={(e) => onChange({ letterSpacing: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Word Space</span>
            <span className="font-mono text-[var(--studio-text)]">
              {style.wordSpacing ?? 0}px
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={style.wordSpacing ?? 0}
            onChange={(e) => onChange({ wordSpacing: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      </div>

      {/* Text Fill Color + Swatches */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--studio-muted)] flex items-center gap-1">
            <Palette className="w-3 h-3" />
            Text Fill Color
          </span>
          <span className="font-mono text-[var(--studio-muted)] uppercase">{style.color}</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            type="color"
            value={style.color}
            onChange={(e) =>
              onGuardColor(e.target.value, "#FFFFFF", (safe) =>
                onChange({ color: safe })
              )
            }
            className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
            aria-label={`${label} color`}
          />
          {QUICK_COLOR_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onChange({ color: hex })}
              title={hex}
              className={`w-5 h-5 rounded border transition-transform ${
                style.color.toUpperCase() === hex
                  ? "border-[#EAB308] scale-110"
                  : "border-[var(--studio-border-strong)]"
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {/* Active Highlight Color */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--studio-muted)]">Active Word Highlight</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[var(--studio-muted)] uppercase">
            {style.highlightColor || "#FACC15"}
          </span>
          <input
            type="color"
            value={style.highlightColor || "#FACC15"}
            onChange={(e) =>
              onGuardColor(e.target.value, "#FACC15", (safe) =>
                onChange({ highlightColor: safe })
              )
            }
            className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
            aria-label={`${label} highlight color`}
          />
        </div>
      </div>

      {/* Stroke Color & Thickness */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--studio-muted)]">Stroke Thickness</span>
          <span className="font-mono text-[var(--studio-text)]">{style.strokeWidth}px</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={style.strokeColor}
            onChange={(e) =>
              onGuardColor(e.target.value, "#0B0D10", (safe) =>
                onChange({ strokeColor: safe })
              )
            }
            className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer shrink-0"
            aria-label={`${label} stroke color`}
          />
          <input
            type="range"
            min={0}
            max={22}
            step={1}
            value={style.strokeWidth}
            onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      </div>

      {/* Drop Shadow Depth & Blur + Case Transform */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          {isEnglish ? (
            <select
              value={style.textTransform || "none"}
              onChange={(e) => onChange({ textTransform: e.target.value })}
              className="bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2 py-1 text-[11px] text-[var(--studio-text)]"
            >
              <option value="none">Case: As-is</option>
              <option value="capitalize">Case: Title</option>
              <option value="uppercase">Case: UPPER</option>
            </select>
          ) : (
            <span className="text-[11px] text-[var(--studio-muted)]">Drop Shadow</span>
          )}

          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(style.shadow)}
              onChange={(e) => onChange({ shadow: e.target.checked })}
              className="accent-[#EAB308]"
            />
            Enable Shadow
          </label>
        </div>

        {style.shadow && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[var(--studio-muted)]">Shadow Depth</span>
                <span className="font-mono text-[var(--studio-text)]">
                  {style.shadowDepth ?? 4}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={style.shadowDepth ?? 4}
                onChange={(e) => onChange({ shadowDepth: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[var(--studio-muted)]">Shadow Blur</span>
                <span className="font-mono text-[var(--studio-text)]">
                  {style.shadowBlur ?? 4}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={style.shadowBlur ?? 4}
                onChange={(e) => onChange({ shadowBlur: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ContainerControlBlock({ containerStyle, onChange, onGuardColor }) {
  const hasBox = containerStyle.mode !== "none";

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--studio-text)] flex items-center gap-1.5">
          <Box className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
          Backing Container
        </span>
      </div>

      <select
        value={containerStyle.mode || "none"}
        onChange={(e) => onChange({ mode: e.target.value })}
        className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
        aria-label="Backing Container Mode"
      >
        {CONTAINER_MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>

      {hasBox && (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--studio-muted)]">Box Color</span>
              <span className="font-mono text-[var(--studio-muted)] uppercase">
                {containerStyle.bgColor || "#111318"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="color"
                value={containerStyle.bgColor || "#111318"}
                onChange={(e) =>
                  onGuardColor(e.target.value, "#111318", (safe) =>
                    onChange({ bgColor: safe })
                  )
                }
                className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
                aria-label="Backing box color"
              />
              {CONTAINER_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange({ bgColor: hex })}
                  title={hex}
                  className={`w-5 h-5 rounded border transition-transform ${
                    (containerStyle.bgColor || "").toUpperCase() === hex
                      ? "border-[#EAB308] scale-110"
                      : "border-[var(--studio-border-strong)]"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--studio-muted)]">Corner Radius</span>
                <span className="font-mono text-[var(--studio-text)]">
                  {containerStyle.radius ?? 18}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={containerStyle.radius ?? 18}
                onChange={(e) => onChange({ radius: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--studio-muted)]">Opacity</span>
                <span className="font-mono text-[var(--studio-text)]">
                  {Math.round((containerStyle.bgOpacity ?? 0.96) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1}
                step={0.01}
                value={containerStyle.bgOpacity ?? 0.96}
                onChange={(e) => onChange({ bgOpacity: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label className="inline-flex items-center gap-1.5 text-[var(--studio-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={
                  Boolean(containerStyle.accentBar) ||
                  containerStyle.mode === "lower-third"
                }
                disabled={containerStyle.mode === "lower-third"}
                onChange={(e) => onChange({ accentBar: e.target.checked })}
                className="accent-[#EAB308]"
              />
              Left Accent Bar
            </label>
            <input
              type="color"
              value={containerStyle.accentColor || "#F59E0B"}
              onChange={(e) =>
                onGuardColor(e.target.value, "#F59E0B", (safe) =>
                  onChange({ accentColor: safe })
                )
              }
              className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
              aria-label="Container accent color"
            />
          </div>
        </>
      )}

      <label className="flex items-center justify-between text-[11px] text-[var(--studio-muted)] cursor-pointer select-none">
        <span>Gold quote divider rule</span>
        <input
          type="checkbox"
          checked={Boolean(containerStyle.dividerEnabled)}
          onChange={(e) => onChange({ dividerEnabled: e.target.checked })}
          className="accent-[#EAB308]"
        />
      </label>
    </div>
  );
}
