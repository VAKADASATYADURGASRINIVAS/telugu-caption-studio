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
    <aside className="w-full lg:w-[364px] xl:w-[384px] shrink-0 bg-[#12151B] border-b lg:border-b-0 lg:border-r border-white/[0.08] overflow-y-auto divide-y divide-white/[0.06]">
      {/* 1. Audio Source Uploader & Provider Selection */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA3B2] flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-[#EAB308]" />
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
              ? "border-[#EAB308] bg-[#EAB308]/10"
              : "border-white/[0.12] bg-[#171B22]/80 hover:border-white/25 hover:bg-[#171B22]"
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
            <div className="h-9 w-9 rounded-md bg-[#12151B] border border-white/[0.08] flex items-center justify-center shrink-0">
              {isTranscribing ? (
                <Loader2 className="w-4 h-4 text-[#EAB308] animate-spin" />
              ) : (
                <Upload className="w-4 h-4 text-[#EAB308]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#F4F6F8] truncate">
                {isTranscribing
                  ? "Transcribing Telugu audio..."
                  : audioName || "Drop Telugu audio here"}
              </p>
              <p className="text-[11px] text-[#9AA3B2] mt-0.5">
                .mp3, .wav, .m4a, .ogg
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={provider}
            onChange={(e) => onProviderChange(e.target.value)}
            className="flex-1 bg-[#171B22] border border-white/[0.08] rounded-md px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:outline-none focus:border-[#EAB308]"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#171B22] hover:bg-[#1E242E] text-[#F4F6F8] border border-white/[0.08] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTranscribing ? "animate-spin" : ""}`} />
              Re-sync
            </button>
          )}
        </div>

        {backendHealth && (
          <div className="flex items-center gap-2.5 text-[10px] text-[#9AA3B2]">
            <span className="inline-flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  geminiEnabled ? "bg-[#10B981]" : "bg-white/20"
                }`}
              />
              Gemini {geminiEnabled ? "ready" : "unset"}
            </span>
            <span className="text-white/15">•</span>
            <span className="inline-flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  groqEnabled ? "bg-[#10B981]" : "bg-white/20"
                }`}
              />
              Groq {groqEnabled ? "ready" : "unset"}
            </span>
          </div>
        )}

        {transcribeError && (
          <div className="rounded-md bg-[#171B22] border border-[#F59E0B]/35 p-2.5 text-xs space-y-1.5">
            <div className="flex items-start gap-2 text-[#F59E0B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-snug">{transcribeError}</p>
            </div>
            <button
              type="button"
              onClick={onUseOfflineFallback}
              className="text-[11px] font-medium text-[#EAB308] hover:underline"
            >
              Populate offline starter captions for this audio →
            </button>
          </div>
        )}
      </section>

      {/* 2. Caption Script Mode & English Format */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA3B2] flex items-center gap-1.5">
            <Languages className="w-3.5 h-3.5 text-[#EAB308]" />
            Caption Script Mode
          </h2>
          <span className="text-[10px] text-[#9AA3B2]">Live switch</span>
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
                    ? "bg-[#EAB308]/12 border-[#EAB308]/70 text-[#F4F6F8]"
                    : "bg-[#171B22]/60 border-white/[0.06] text-[#9AA3B2] hover:border-white/15 hover:text-[#F4F6F8]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`text-[11px] font-mono ${
                    active ? "text-[#EAB308]" : "text-[#9AA3B2]/70"
                  }`}
                >
                  {opt.short}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5 pt-0.5">
          <span className="block text-[11px] text-[#9AA3B2]">English Line Format</span>
          <div className="grid grid-cols-2 p-0.5 rounded-md bg-[#0B0D10] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => onEnglishModeChange("phonetic")}
              className={`py-1.5 rounded text-[11px] font-medium transition-colors ${
                englishMode === "phonetic"
                  ? "bg-[#171B22] text-[#EAB308]"
                  : "text-[#9AA3B2] hover:text-[#F4F6F8]"
              }`}
            >
              Phonetic (Telugish)
            </button>
            <button
              type="button"
              onClick={() => onEnglishModeChange("meaning")}
              className={`py-1.5 rounded text-[11px] font-medium transition-colors ${
                englishMode === "meaning"
                  ? "bg-[#171B22] text-[#EAB308]"
                  : "text-[#9AA3B2] hover:text-[#F4F6F8]"
              }`}
            >
              English Meaning
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between text-[11px] text-[#9AA3B2] cursor-pointer select-none pt-0.5">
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
          className="grid grid-cols-4 p-0.5 rounded-md bg-[#0B0D10] border border-white/[0.07]"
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
                    ? "bg-[#171B22] text-[#F59E0B]"
                    : "text-[#9AA3B2] hover:text-[#F4F6F8]"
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
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA3B2] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                Trending
              </h2>
              <span className="text-[10px] text-[#9AA3B2]">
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
                        ? "bg-[#171B22] border-[#F59E0B] text-[#F4F6F8]"
                        : "bg-[#171B22]/45 border-white/[0.06] text-[#9AA3B2] hover:border-white/15 hover:text-[#F4F6F8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold truncate text-[#F4F6F8]">
                        {preset.name}
                      </span>
                      {preset.badge && (
                        <span
                          className={`text-[9px] font-mono shrink-0 ${
                            active ? "text-[#F59E0B]" : "text-[#9AA3B2]"
                          }`}
                        >
                          {preset.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#9AA3B2] mt-1 line-clamp-1 leading-tight">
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
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA3B2] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#EAB308]" />
                Studio Templates
              </h2>
              <span className="text-[10px] text-[#9AA3B2]">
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
                        ? "bg-[#171B22] border-[#F59E0B] text-[#F4F6F8]"
                        : "bg-[#171B22]/45 border-white/[0.06] text-[#9AA3B2] hover:border-white/15 hover:text-[#F4F6F8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold truncate text-[#F4F6F8]">
                        {preset.name}
                      </span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" />
                      )}
                    </div>
                    <p className="text-[10px] text-[#9AA3B2] mt-1 line-clamp-1 leading-tight">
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
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA3B2] flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 text-[#EAB308]" />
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
                    ? "bg-[#171B22] border-[#EAB308] text-[#F4F6F8]"
                    : "bg-[#171B22]/45 border-white/[0.06] text-[#9AA3B2] hover:border-white/15"
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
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
                    ? "bg-[#EAB308]/12 border-[#EAB308]/75 text-[#EAB308]"
                    : "bg-[#171B22]/50 border-white/[0.06] text-[#9AA3B2] hover:text-[#F4F6F8]"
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
                ? "bg-[#171B22] border-white/[0.14] text-[#F4F6F8]"
                : "bg-[#171B22]/40 border-white/[0.06] text-[#9AA3B2]"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[#EAB308]" />
              Safe-Zone Guides
            </span>
            <span
              className={`text-[10px] font-mono ${
                showSafeZones ? "text-[#10B981]" : "text-[#9AA3B2]"
              }`}
            >
              {showSafeZones ? "ON" : "OFF"}
            </span>
          </button>

          <select
            value={exportFps}
            onChange={(e) => onExportFpsChange(Number(e.target.value))}
            className="bg-[#171B22] border border-white/[0.08] rounded-md px-2 py-1.5 text-xs text-[#F4F6F8] focus:outline-none focus:border-[#EAB308]"
            aria-label="Export frame rate"
          >
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>
        </div>

        <label className="flex items-center justify-between text-[11px] text-[#9AA3B2] cursor-pointer select-none">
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
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA3B2] flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-[#EAB308]" />
              Typography & Style Controls
            </h2>
          </div>

          {chromaGuardNotice && (
            <div className="flex items-start gap-2 rounded-md bg-[#171B22] border border-[#F59E0B]/40 p-2 text-[11px] text-[#F59E0B]">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{chromaGuardNotice}</span>
            </div>
          )}

          {captionLanguage === "both" && (
            <div className="grid grid-cols-2 p-0.5 rounded-md bg-[#0B0D10] border border-white/[0.07]">
              <button
                type="button"
                onClick={() => setActiveStyleTab("telugu")}
                className={`py-1.5 rounded text-xs font-medium transition-colors ${
                  activeStyleTab === "telugu"
                    ? "bg-[#171B22] text-[#F4F6F8]"
                    : "text-[#9AA3B2] hover:text-[#F4F6F8]"
                }`}
              >
                తెలుగు Line
              </button>
              <button
                type="button"
                onClick={() => setActiveStyleTab("english")}
                className={`py-1.5 rounded text-xs font-medium transition-colors ${
                  activeStyleTab === "english"
                    ? "bg-[#171B22] text-[#F4F6F8]"
                    : "text-[#9AA3B2] hover:text-[#F4F6F8]"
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

          <div className="pt-2 border-t border-white/[0.06]">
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
        <span className="text-xs font-medium text-[#F4F6F8]">{label}</span>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9AA3B2] cursor-pointer">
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
        <label className="block text-[11px] text-[#9AA3B2]">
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
          className="w-full bg-[#171B22] border border-white/[0.08] rounded-md px-2.5 py-2 text-xs text-[#F4F6F8] focus:outline-none focus:border-[#EAB308]"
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
                        ? "bg-[#EAB308]/15 text-[#EAB308]"
                        : "bg-[#171B22] text-[#9AA3B2] hover:text-[#F4F6F8]"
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
                        ? "bg-[#171B22] border-[#F59E0B] text-[#F4F6F8]"
                        : "bg-[#0B0D10]/70 border-white/[0.06] text-[#9AA3B2] hover:border-white/15"
                    }`}
                  >
                    <div
                      className="text-xs text-[#F4F6F8] truncate"
                      style={{ fontFamily: font.fontStack }}
                    >
                      {previewSample}
                    </div>
                    <div className="text-[10px] text-[#9AA3B2] truncate mt-0.5">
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
            <span className="text-[#9AA3B2]">Size</span>
            <span className="font-mono text-[#F4F6F8]">{style.fontSize}px</span>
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
          <label className="block text-[11px] text-[#9AA3B2]">Weight</label>
          <select
            value={style.fontWeight}
            onChange={(e) => onChange({ fontWeight: Number(e.target.value) })}
            className="w-full bg-[#171B22] border border-white/[0.08] rounded-md px-2 py-1 text-xs text-[#F4F6F8]"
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
            <span className="text-[#9AA3B2]">Line Height</span>
            <span className="font-mono text-[#F4F6F8]">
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
            <span className="text-[#9AA3B2]">Vertical Y</span>
            <span className="font-mono text-[#F4F6F8]">{style.yPct}%</span>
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
            <span className="text-[#9AA3B2]">Letter Space</span>
            <span className="font-mono text-[#F4F6F8]">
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
            <span className="text-[#9AA3B2]">Word Space</span>
            <span className="font-mono text-[#F4F6F8]">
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
          <span className="text-[#9AA3B2] flex items-center gap-1">
            <Palette className="w-3 h-3" />
            Text Fill Color
          </span>
          <span className="font-mono text-[#9AA3B2] uppercase">{style.color}</span>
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
            className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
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
                  : "border-white/15"
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {/* Active Highlight Color */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#9AA3B2]">Active Word Highlight</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[#9AA3B2] uppercase">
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
            className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
            aria-label={`${label} highlight color`}
          />
        </div>
      </div>

      {/* Stroke Color & Thickness */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#9AA3B2]">Stroke Thickness</span>
          <span className="font-mono text-[#F4F6F8]">{style.strokeWidth}px</span>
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
            className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer shrink-0"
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
              className="bg-[#171B22] border border-white/[0.08] rounded-md px-2 py-1 text-[11px] text-[#F4F6F8]"
            >
              <option value="none">Case: As-is</option>
              <option value="capitalize">Case: Title</option>
              <option value="uppercase">Case: UPPER</option>
            </select>
          ) : (
            <span className="text-[11px] text-[#9AA3B2]">Drop Shadow</span>
          )}

          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9AA3B2] cursor-pointer">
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
                <span className="text-[#9AA3B2]">Shadow Depth</span>
                <span className="font-mono text-[#F4F6F8]">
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
                <span className="text-[#9AA3B2]">Shadow Blur</span>
                <span className="font-mono text-[#F4F6F8]">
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
        <span className="text-xs font-medium text-[#F4F6F8] flex items-center gap-1.5">
          <Box className="w-3.5 h-3.5 text-[#EAB308]" />
          Backing Container
        </span>
      </div>

      <select
        value={containerStyle.mode || "none"}
        onChange={(e) => onChange({ mode: e.target.value })}
        className="w-full bg-[#171B22] border border-white/[0.08] rounded-md px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:outline-none focus:border-[#EAB308]"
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
              <span className="text-[#9AA3B2]">Box Color</span>
              <span className="font-mono text-[#9AA3B2] uppercase">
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
                className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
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
                      : "border-white/15"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9AA3B2]">Corner Radius</span>
                <span className="font-mono text-[#F4F6F8]">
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
                <span className="text-[#9AA3B2]">Opacity</span>
                <span className="font-mono text-[#F4F6F8]">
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
            <label className="inline-flex items-center gap-1.5 text-[#9AA3B2] cursor-pointer">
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
              className="w-7 h-6 rounded bg-transparent border border-white/15 cursor-pointer"
              aria-label="Container accent color"
            />
          </div>
        </>
      )}

      <label className="flex items-center justify-between text-[11px] text-[#9AA3B2] cursor-pointer select-none">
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
