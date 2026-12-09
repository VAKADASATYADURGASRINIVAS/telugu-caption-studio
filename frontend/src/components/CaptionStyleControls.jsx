import React, { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Box,
  Palette,
  ShieldAlert,
  Sparkles,
  Type,
  Wand2,
} from "lucide-react";
import {
  ANIMATION_MODES,
  CONTAINER_COLOR_SWATCHES,
  CONTAINER_MODES,
  ENGLISH_FONTS,
  getFontMeta,
  getFontStack,
  HIGHLIGHT_COLOR_SWATCHES,
  isChromaRiskColor,
  LAYOUT_MODES,
  QUICK_COLOR_SWATCHES,
  sanitizeChromaSafeColor,
  SHADOW_COLOR_SWATCHES,
  TELUGU_FONTS,
  TEXT_ALIGN_OPTIONS,
  UNDERLINE_STYLES,
} from "../constants/studioPresets";

const WORD_HIGHLIGHT_OPTIONS = [
  { id: "color", label: "Color Highlight" },
  { id: "active-box", label: "Active Box" },
  { id: "chip", label: "Word Chips" },
  { id: "paper-tag", label: "Paper Tags" },
  { id: "spotlight", label: "Spotlight Glow" },
  { id: "karaoke-fill", label: "Karaoke Sweep" },
  { id: "underline", label: "Active Underline" },
];

const ENGLISH_FONT_GROUPS = [
  { id: "Sans", label: "Sans / Editorial / Modern" },
  { id: "Serif", label: "Serif / Classic / Luxury" },
  { id: "Display", label: "Display / Bold / Script / Specialty" },
];

export default function CaptionStyleControls({
  captionLanguage,
  englishMode,
  teluguStyle,
  onTeluguStyleChange,
  englishStyle,
  onEnglishStyleChange,
  containerStyle,
  onContainerStyleChange,
  fxStyle,
  onFxStyleChange,
  animationId,
  onAnimationChange,
  animationSpeed,
  onAnimationSpeedChange,
  animationIntensity,
  onAnimationIntensityChange,
  onHighlightColorPick,
  showFontCards = false,
  compact = false,
}) {
  const [activeStyleTab, setActiveStyleTab] = useState(
    captionLanguage === "english" ? "english" : "telugu"
  );
  const [chromaGuardNotice, setChromaGuardNotice] = useState("");

  const activeLine =
    captionLanguage === "english"
      ? "english"
      : captionLanguage === "telugu"
      ? "telugu"
      : activeStyleTab;

  const activeTeluguFontMeta = getFontMeta(teluguStyle.fontFamily, true);
  const activeEnglishFontMeta = getFontMeta(englishStyle.fontFamily, false);

  const guardColorInput = (hex, fallback, applyFn) => {
    if (isChromaRiskColor(hex)) {
      setChromaGuardNotice(
        "Pure chroma green (#00FF00 / bright mint) and blue (#0000FF) blocked to keep chroma keying clean."
      );
      applyFn(fallback);
      return;
    }
    setChromaGuardNotice("");
    applyFn(sanitizeChromaSafeColor(hex, fallback));
  };

  const activeHighlightHex =
    activeLine === "english"
      ? englishStyle.highlightColor || "#FACC15"
      : teluguStyle.highlightColor || "#FACC15";

  const handleHighlightPick = (rawHex) => {
    guardColorInput(rawHex, "#FACC15", (safe) => {
      if (typeof onHighlightColorPick === "function") {
        onHighlightColorPick(safe, captionLanguage === "both" ? "both" : activeLine);
      } else {
        if (activeLine === "english") {
          onEnglishStyleChange({ highlightColor: safe });
        } else {
          onTeluguStyleChange({ highlightColor: safe });
        }
      }
    });
  };

  return (
    <div className="space-y-4">
      {chromaGuardNotice && (
        <div className="flex items-start gap-2 rounded-md bg-[var(--studio-surface)] border border-[#F59E0B]/45 p-2 text-[11px] text-[var(--studio-accent-text)]">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{chromaGuardNotice}</span>
        </div>
      )}

      {/* Dual-script simultaneous size controls when Both is selected */}
      {captionLanguage === "both" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 p-0.5 rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)]">
            <button
              type="button"
              onClick={() => setActiveStyleTab("telugu")}
              className={`py-1.5 rounded text-xs font-medium transition-colors ${
                activeLine === "telugu"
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
                activeLine === "english"
                  ? "bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-sm"
                  : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
              }`}
            >
              English Line
            </button>
          </div>

          <div className="rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)] p-2.5 space-y-2">
            <span className="block text-[10px] uppercase tracking-wider text-[var(--studio-muted)] font-semibold">
              Dual Script Size Scaling
            </span>
            <SizeRow
              label="తెలుగు"
              min={24}
              max={96}
              value={teluguStyle.fontSize}
              onChange={(val) => onTeluguStyleChange({ fontSize: val })}
            />
            <SizeRow
              label="English"
              min={18}
              max={76}
              value={englishStyle.fontSize}
              onChange={(val) => onEnglishStyleChange({ fontSize: val })}
            />
          </div>
        </div>
      )}

      {/* Active Script Typography & Colors */}
      {activeLine === "telugu" ? (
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
          fxStyle={fxStyle}
          onFxChange={onFxStyleChange}
          showFontCards={showFontCards && !compact}
          isEnglish={false}
        />
      ) : (
        <StyleControlBlock
          label={englishMode === "meaning" ? "English Meaning" : "English Phonetic (Telugish)"}
          previewSample="VaniScreen Studio"
          style={englishStyle}
          fonts={ENGLISH_FONTS}
          activeFontMeta={activeEnglishFontMeta}
          minSize={18}
          maxSize={76}
          onChange={onEnglishStyleChange}
          onGuardColor={guardColorInput}
          fxStyle={fxStyle}
          onFxChange={onFxStyleChange}
          showFontCards={showFontCards && !compact}
          isEnglish={true}
        />
      )}

      {/* Highlight / Active Word & Accent Controls */}
      <div className="pt-2 border-t border-[var(--studio-border)] space-y-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--studio-text)] font-medium flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
            Highlight / Accent Color
          </span>
          <span className="font-mono text-[var(--studio-muted)] uppercase">
            {activeHighlightHex}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            type="color"
            value={activeHighlightHex}
            onChange={(e) => handleHighlightPick(e.target.value)}
            className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
            aria-label="Custom highlight color"
          />
          {HIGHLIGHT_COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch.hex}
              type="button"
              onClick={() => handleHighlightPick(swatch.hex)}
              title={`${swatch.label} (${swatch.hex})`}
              aria-label={`Set highlight color ${swatch.label}`}
              className={`w-5 h-5 rounded border transition-transform ${
                activeHighlightHex.toUpperCase() === swatch.hex
                  ? "border-[#EAB308] scale-110 ring-1 ring-[#EAB308]"
                  : "border-[var(--studio-border-strong)]"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          ))}
        </div>

        <div className="space-y-1">
          <span className="block text-[10px] text-[var(--studio-muted)]">Apply Highlight To</span>
          <div className="grid grid-cols-3 gap-1">
            <TargetTogglePill
              label="Active Word"
              active={fxStyle?.highlightWord !== false}
              onClick={() =>
                onFxStyleChange({ highlightWord: fxStyle?.highlightWord === false })
              }
            />
            <TargetTogglePill
              label="Accent Line"
              active={Boolean(fxStyle?.highlightAccentLine)}
              onClick={() =>
                onFxStyleChange({ highlightAccentLine: !fxStyle?.highlightAccentLine })
              }
            />
            <TargetTogglePill
              label="Pill / Box BG"
              active={Boolean(fxStyle?.highlightPillBg)}
              onClick={() => {
                const nextPill = !fxStyle?.highlightPillBg;
                onFxStyleChange({
                  highlightPillBg: nextPill,
                  highlightBgColor: nextPill ? activeHighlightHex : fxStyle?.highlightBgColor,
                });
              }}
            />
          </div>
        </div>
      </div>

      {/* Layout, 3D Depth & Shadow Color */}
      <div className="pt-2 border-t border-[var(--studio-border)] space-y-3">
        <span className="text-xs font-medium text-[var(--studio-text)] flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
          Layout, 3D Depth & Shadow
        </span>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="block text-[10px] text-[var(--studio-muted)]">Layout Lockup</label>
            <select
              value={fxStyle?.layoutMode || "standard"}
              onChange={(e) => onFxStyleChange({ layoutMode: e.target.value })}
              className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2 py-1.5 text-[11px] text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
            >
              {LAYOUT_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-[var(--studio-muted)]">Word Style</label>
            <select
              value={fxStyle?.wordHighlightMode || "color"}
              onChange={(e) => {
                const mode = e.target.value;
                const usesPill = ["active-box", "chip", "paper-tag"].includes(mode);
                onFxStyleChange({
                  wordHighlightMode: mode,
                  highlightPillBg: usesPill,
                  highlightBgColor: usesPill ? activeHighlightHex : fxStyle?.highlightBgColor,
                });
              }}
              className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2 py-1.5 text-[11px] text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
            >
              {WORD_HIGHLIGHT_OPTIONS.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="block text-[10px] text-[var(--studio-muted)]">Underline Decor</label>
            <select
              value={fxStyle?.underlineStyle || "none"}
              onChange={(e) => onFxStyleChange({ underlineStyle: e.target.value })}
              className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2 py-1.5 text-[11px] text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
            >
              {UNDERLINE_STYLES.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[var(--studio-muted)]">3D Extrude</span>
              <span className="font-mono text-[var(--studio-text)]">
                {fxStyle?.extrudeDepth || 0}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={fxStyle?.extrudeDepth || 0}
              onChange={(e) => onFxStyleChange({ extrudeDepth: Number(e.target.value) })}
              className="w-full studio-slider mt-1"
            />
          </div>
        </div>

        {/* Shadow / 3D Depth Color Picker */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Shadow / 3D Depth Color</span>
            <span className="font-mono text-[var(--studio-muted)] uppercase">
              {fxStyle?.extrudeColor || "#090B0E"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <input
              type="color"
              value={fxStyle?.extrudeColor || "#090B0E"}
              onChange={(e) =>
                guardColorInput(e.target.value, "#090B0E", (safe) =>
                  onFxStyleChange({ extrudeColor: safe, shadowColor: safe })
                )
              }
              className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
              aria-label="Shadow and 3D depth color"
            />
            {SHADOW_COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onFxStyleChange({ extrudeColor: hex, shadowColor: hex })}
                title={hex}
                className={`w-5 h-5 rounded border transition-transform ${
                  (fxStyle?.extrudeColor || "").toUpperCase() === hex
                    ? "border-[#EAB308] scale-110"
                    : "border-[var(--studio-border-strong)]"
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label className="inline-flex items-center gap-1.5 text-[var(--studio-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fxStyle?.italic)}
              onChange={(e) => onFxStyleChange({ italic: e.target.checked })}
              className="accent-[#EAB308]"
            />
            Italic slant
          </label>

          <label className="inline-flex items-center gap-1.5 text-[var(--studio-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(fxStyle?.hollowFill)}
              onChange={(e) => onFxStyleChange({ hollowFill: e.target.checked })}
              className="accent-[#EAB308]"
            />
            Hollow outline
          </label>

          <input
            type="color"
            value={fxStyle?.underlineColor || "#F59E0B"}
            onChange={(e) =>
              guardColorInput(e.target.value, "#F59E0B", (safe) =>
                onFxStyleChange({ underlineColor: safe })
              )
            }
            title="Accent Underline Color"
            className="w-7 h-6 rounded bg-transparent border border-[var(--studio-border-strong)] cursor-pointer"
            aria-label="Decor accent color"
          />
        </div>
      </div>

      {/* Backing Container */}
      <div className="pt-2 border-t border-[var(--studio-border)]">
        <ContainerControlBlock
          containerStyle={containerStyle}
          onChange={onContainerStyleChange}
          onGuardColor={guardColorInput}
        />
      </div>

      {/* Animation Speed & Intensity */}
      {onAnimationChange && (
        <div className="pt-2 border-t border-[var(--studio-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--studio-text)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
              Motion & Animation
            </span>
          </div>

          <select
            value={animationId}
            onChange={(e) => onAnimationChange(e.target.value)}
            aria-label="Motion Animation Selector"
            className="w-full bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:outline-none focus:border-[#EAB308]"
          >
            {ANIMATION_MODES.map((anim) => (
              <option key={anim.id} value={anim.id}>
                {anim.label} — {anim.description}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[var(--studio-muted)]">Speed</span>
                <span className="font-mono text-[var(--studio-text)]">
                  {(Number(animationSpeed) || 1).toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={animationSpeed ?? 1}
                onChange={(e) => onAnimationSpeedChange(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[var(--studio-muted)]">Intensity</span>
                <span className="font-mono text-[var(--studio-text)]">
                  {Math.round((Number(animationIntensity) || 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2.0}
                step={0.05}
                value={animationIntensity ?? 1}
                onChange={(e) => onAnimationIntensityChange(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TargetTogglePill({ label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`py-1 px-1.5 rounded border text-[10px] font-medium transition-colors ${
        active
          ? "bg-[var(--studio-accent-tint)] border-[#EAB308]/75 text-[var(--studio-accent-text)]"
          : "bg-[var(--studio-surface-soft)] border-[var(--studio-border)] text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
      }`}
    >
      {label}
    </button>
  );
}

function SizeRow({ label, min, max, value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] text-[var(--studio-muted)] w-12 shrink-0">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 studio-slider"
      />
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
        }}
        className="w-12 bg-[var(--studio-panel)] border border-[var(--studio-border)] rounded px-1.5 py-0.5 text-[11px] font-mono text-[var(--studio-text)] text-center"
        aria-label={`${label} font size`}
      />
    </div>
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
  fxStyle,
  onFxChange,
  showFontCards,
  isEnglish,
}) {
  const [fontGroupFilter, setFontGroupFilter] = useState("All");

  const filteredGalleryFonts =
    !isEnglish || fontGroupFilter === "All"
      ? fonts
      : fonts.filter((f) => f.group === fontGroupFilter);

  const hasGradient = Array.isArray(fxStyle?.gradientColors) && fxStyle.gradientColors.length >= 2;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--studio-text)] flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
          {label}
        </span>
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

      {/* Font Family Dropdown with Live Preview */}
      <div className="space-y-2">
        <label className="block text-[11px] text-[var(--studio-muted)]">
          Font Family ({fonts.length} faces)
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

            <div className="grid grid-cols-2 gap-1.5 max-h-[240px] overflow-y-auto pr-1">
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

      {/* Font Size (Slider + Numeric Input) & Weight */}
      <div className="grid grid-cols-5 gap-2 items-end">
        <div className="col-span-3 space-y-1">
          <div className="flex justify-between items-center text-[11px]">
            <span className="text-[var(--studio-muted)]">Font Size</span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={minSize}
                max={maxSize}
                value={style.fontSize}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) {
                    onChange({ fontSize: Math.max(minSize, Math.min(maxSize, n)) });
                  }
                }}
                aria-label={`${label} font size`}
                className="w-12 bg-[var(--studio-input)] border border-[var(--studio-border)] rounded px-1 py-0.5 text-[11px] font-mono text-[var(--studio-text)] text-center"
              />
              <span className="text-[10px] text-[var(--studio-muted)]">px</span>
            </div>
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

      {/* Alignment + X/Y Position */}
      <div className="grid grid-cols-3 gap-2 items-center">
        <span className="text-[11px] text-[var(--studio-muted)]">Alignment</span>
        <div className="col-span-2 grid grid-cols-3 p-0.5 rounded-md bg-[var(--studio-input)] border border-[var(--studio-border)]">
          {TEXT_ALIGN_OPTIONS.map((al) => {
            const active = (style.textAlign || "center") === al.id;
            const Icon =
              al.id === "left" ? AlignLeft : al.id === "right" ? AlignRight : AlignCenter;
            return (
              <button
                key={al.id}
                type="button"
                onClick={() => onChange({ textAlign: al.id })}
                title={`Align ${al.label}`}
                aria-label={`Align ${al.label}`}
                className={`py-1 rounded flex items-center justify-center transition-colors ${
                  active
                    ? "bg-[var(--studio-surface)] text-[var(--studio-accent-text)]"
                    : "text-[var(--studio-muted)] hover:text-[var(--studio-text)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[var(--studio-muted)]">Horizontal X</span>
            <span className="font-mono text-[var(--studio-text)]">
              {(style.xOffsetPct ?? 0) > 0 ? `+${style.xOffsetPct}` : style.xOffsetPct ?? 0}%
            </span>
          </div>
          <input
            type="range"
            min={-35}
            max={35}
            step={1}
            value={style.xOffsetPct ?? 0}
            onChange={(e) => onChange({ xOffsetPct: Number(e.target.value) })}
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
            min={10}
            max={93}
            step={1}
            value={style.yPct}
            onChange={(e) => onChange({ yPct: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      </div>

      {/* Line Height, Letter Spacing & Word Spacing */}
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-[var(--studio-muted)]">Line Ht</span>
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
          <div className="flex justify-between text-[10px]">
            <span className="text-[var(--studio-muted)]">Tracking</span>
            <span className="font-mono text-[var(--studio-text)]">
              {style.letterSpacing ?? 0}px
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={10}
            step={0.5}
            value={style.letterSpacing ?? 0}
            onChange={(e) => onChange({ letterSpacing: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-[var(--studio-muted)]">Word Spc</span>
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

      {/* Primary Text Color + Swatches */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--studio-muted)] flex items-center gap-1.5">
            Primary Text Color
            {hasGradient && (
              <button
                type="button"
                onClick={() => onFxChange({ gradientColors: null })}
                className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--studio-accent-tint)] text-[var(--studio-accent-text)]"
              >
                Gradient active (Clear)
              </button>
            )}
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

      {/* Outline / Stroke Color & Thickness */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--studio-muted)]">Outline / Stroke Color & Width</span>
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
          Container / Pill Background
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
              <span className="text-[var(--studio-muted)]">Background Color</span>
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
                min={0.0}
                max={1}
                step={0.02}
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
