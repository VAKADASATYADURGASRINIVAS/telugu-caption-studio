import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  formatCompactTime,
  formatTimecode,
  getCaptionEnglishText,
} from "../utils/timeFormat";

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CenterStage({
  canvasRef,
  aspectRatio,
  chromaMode,
  captionLanguage,
  englishMode,
  showSafeZones,
  captions,
  activeCaptionId,
  currentTime,
  audioDuration,
  isPlaying,
  isMuted,
  hasAudio,
  isExporting,
  exportProgress,
  exportCurrentTime,
  exportResult,
  exportError,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onStartExport,
  onCancelExport,
  onSelectSegment,
}) {
  const stageWrapperRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ width: 320, height: 568 });

  // Measure available center monitor space so 9:16, 16:9, and 1:1 fit without clipping
  useEffect(() => {
    const el = stageWrapperRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const pad = 16;
      const availW = Math.max(180, rect.width - pad);
      const availH = Math.max(180, rect.height - pad);
      const targetRatio = aspectRatio.width / aspectRatio.height;

      let w = availW;
      let h = w / targetRatio;
      if (h > availH) {
        h = availH;
        w = h * targetRatio;
      }
      setBoxSize({
        width: Math.floor(w),
        height: Math.floor(h),
      });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspectRatio.width, aspectRatio.height]);

  const exportButtonLabel =
    chromaMode.id === "blue"
      ? "Export Blue-Screen Video"
      : "Export Green-Screen Video";

  const handleTrackClick = (e) => {
    if (!hasAudio || audioDuration <= 0 || isExporting) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * audioDuration);
  };

  return (
    <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0E1013]">
      {/* Studio Monitor Status Header */}
      <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#16191F]/65 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#F3F4F6]">
            <span
              className={`w-2 h-2 rounded-full ${
                hasAudio ? "bg-[#10B981]" : "bg-[#9CA3AF]"
              }`}
            />
            {isExporting ? "Rendering Chroma Stream" : hasAudio ? "Audio Synced" : "No Audio"}
          </span>
          <span className="text-white/20">|</span>
          <span className="font-mono text-[#9CA3AF]">
            {aspectRatio.width}×{aspectRatio.height}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1D2129] border border-white/[0.06] text-[11px] font-mono text-[#F3F4F6]">
            <span
              className="w-2.5 h-2.5 rounded-sm border border-white/25"
              style={{ backgroundColor: chromaMode.hex }}
            />
            {chromaMode.hex}
          </span>
        </div>

        <div className="text-[11px] text-[#9CA3AF]">
          {showSafeZones && !isExporting ? (
            <span>Safe-zone guides visible (excluded from export)</span>
          ) : (
            <span>Pure solid chroma frame</span>
          )}
        </div>
      </div>

      {/* Center Canvas Stage */}
      <div
        ref={stageWrapperRef}
        className="flex-1 min-h-[260px] flex items-center justify-center p-3 overflow-hidden relative"
      >
        <div
          className="relative rounded-lg overflow-hidden shadow-2xl border border-white/[0.12] bg-black select-none"
          style={{
            width: `${boxSize.width}px`,
            height: `${boxSize.height}px`,
          }}
        >
          <canvas
            ref={canvasRef}
            width={aspectRatio.width}
            height={aspectRatio.height}
            className="w-full h-full block"
          />

          {/* Non-exported Safe-Zone Overlay */}
          {showSafeZones && !isExporting && (
            <SafeZoneOverlay aspectRatioId={aspectRatio.id} />
          )}

          {/* Export Live Overlay Badge */}
          {isExporting && (
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#0E1013]/85 border border-[#EAB308]/50 text-[11px] text-[#F3F4F6] pointer-events-none">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-[#EAB308] animate-pulse" />
                Recording exact timeline...
              </span>
              <span className="font-mono text-[#EAB308] tabular-nums">
                {exportProgress}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Transport + Visual Timeline + Export Controls */}
      <div className="shrink-0 bg-[#16191F] border-t border-white/[0.08] px-4 py-3 space-y-3">
        {/* Scrub & Timecode Row */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!hasAudio || isExporting}
            onClick={() => onSeek(0)}
            title="Jump to start (00:00.000)"
            className="p-2 rounded-md bg-[#1D2129] hover:bg-[#252A34] text-[#9CA3AF] hover:text-[#F3F4F6] border border-white/[0.07] disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!hasAudio || isExporting}
            onClick={onTogglePlay}
            className={`h-9 px-3.5 rounded-md inline-flex items-center gap-2 text-xs font-semibold transition-colors disabled:opacity-40 ${
              isPlaying
                ? "bg-[#EAB308] text-[#0E1013]"
                : "bg-[#1D2129] hover:bg-[#272D38] text-[#F3F4F6] border border-white/[0.1]"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                Play
              </>
            )}
          </button>

          <div className="flex-1 min-w-0 flex items-center gap-2.5">
            <input
              type="range"
              min={0}
              max={audioDuration || 1}
              step={0.01}
              value={Math.min(currentTime, audioDuration || 0)}
              disabled={!hasAudio || isExporting}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="w-full studio-slider disabled:opacity-40"
              aria-label="Audio playback scrubber"
            />
          </div>

          <div className="font-mono text-xs tabular-nums text-[#F3F4F6] bg-[#0E1013] px-2.5 py-1.5 rounded border border-white/[0.07] shrink-0">
            <span className="text-[#EAB308]">{formatTimecode(currentTime)}</span>
            <span className="text-[#9CA3AF]"> / {formatTimecode(audioDuration)}</span>
          </div>

          <button
            type="button"
            disabled={!hasAudio}
            onClick={onToggleMute}
            title={isMuted ? "Unmute monitor" : "Mute monitor"}
            className="p-2 rounded-md bg-[#1D2129] hover:bg-[#252A34] text-[#9CA3AF] hover:text-[#F3F4F6] border border-white/[0.07] disabled:opacity-40 transition-colors"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Visual Multi-Segment Timeline Track */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono text-[#9CA3AF]">
            <span>00:00.0</span>
            <span>Timeline Track ({captions.length} segments)</span>
            <span>{formatCompactTime(audioDuration)}</span>
          </div>

          <div
            onClick={handleTrackClick}
            className="relative h-7 rounded-md bg-[#1D2129] border border-white/[0.07] overflow-hidden cursor-pointer select-none"
          >
            {audioDuration > 0 &&
              captions.map((cap) => {
                const leftPct = (cap.start / audioDuration) * 100;
                const widthPct = Math.max(
                  0.8,
                  ((cap.end - cap.start) / audioDuration) * 100
                );
                const isActive = cap.id === activeCaptionId;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isExporting) onSelectSegment(cap);
                    }}
                    title={`#${cap.id}: ${
                      captionLanguage === "english"
                        ? getCaptionEnglishText(cap, englishMode)
                        : cap.telugu
                    }`}
                    className={`absolute top-1 bottom-1 rounded-sm px-1 text-[10px] truncate text-left transition-colors ${
                      isActive
                        ? "bg-[#EAB308]/35 border border-[#EAB308] text-[#F3F4F6]"
                        : "bg-[#2C3340] hover:bg-[#374050] border border-white/10 text-[#9CA3AF]"
                    }`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                    }}
                  >
                    #{cap.id}{" "}
                    {captionLanguage === "english"
                      ? getCaptionEnglishText(cap, englishMode)
                      : cap.telugu}
                  </button>
                );
              })}

            {/* Playhead indicator */}
            {audioDuration > 0 && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#EAB308] pointer-events-none"
                style={{
                  left: `${Math.min(100, Math.max(0, (currentTime / audioDuration) * 100))}%`,
                }}
              />
            )}
          </div>
        </div>

        {/* Export CTA + Live Progress / Result */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="min-w-0 flex-1">
            {isExporting ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#F3F4F6] font-medium">
                    Encoding {chromaMode.shortLabel} ({aspectRatio.shortLabel})...
                  </span>
                  <span className="font-mono text-[#EAB308] tabular-nums">
                    {exportProgress}% • {formatTimecode(exportCurrentTime)} /{" "}
                    {formatTimecode(audioDuration)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#0E1013] overflow-hidden border border-white/[0.06]">
                  <div
                    className="h-full bg-[#EAB308] transition-all duration-150"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            ) : exportError ? (
              <p className="text-xs text-[#F59E0B]">{exportError}</p>
            ) : exportResult ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#10B981] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Ready: {exportResult.filename}
                </span>
                <span className="text-[#9CA3AF] font-mono text-[11px]">
                  Audio {exportResult.targetDuration.toFixed(3)}s • Video{" "}
                  {exportResult.measuredDuration.toFixed(3)}s •{" "}
                  {formatFileSize(exportResult.fileSizeBytes)}
                </span>
                <a
                  href={exportResult.url}
                  download={exportResult.filename}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1D2129] hover:bg-[#272D38] text-[#EAB308] border border-[#EAB308]/30 font-medium"
                >
                  <Download className="w-3 h-3" />
                  Save Again
                </a>
              </div>
            ) : (
              <p className="text-xs text-[#9CA3AF]">
                Locks video length strictly to{" "}
                <span className="font-mono text-[#F3F4F6]">
                  {audioDuration > 0 ? `${audioDuration.toFixed(3)}s` : "0.000s"}
                </span>{" "}
                for clean chroma-key blending in Premiere, Resolve, CapCut & VN.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isExporting ? (
              <button
                type="button"
                onClick={onCancelExport}
                className="px-4 py-2.5 rounded-lg bg-[#1D2129] hover:bg-[#2A303C] text-[#F3F4F6] border border-white/15 text-xs font-semibold inline-flex items-center gap-2"
              >
                <Square className="w-3.5 h-3.5 fill-current text-[#F59E0B]" />
                Cancel ({exportProgress}%)
              </button>
            ) : (
              <button
                type="button"
                disabled={!hasAudio || audioDuration <= 0}
                onClick={onStartExport}
                className="px-4 py-2.5 rounded-lg bg-[#EAB308] hover:bg-[#F59E0B] text-[#0E1013] font-semibold text-xs inline-flex items-center gap-2 transition-colors disabled:opacity-40 shadow-sm"
              >
                <Film className="w-4 h-4" />
                {exportButtonLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function SafeZoneOverlay({ aspectRatioId }) {
  if (aspectRatioId === "9:16") {
    return (
      <div className="absolute inset-0 pointer-events-none">
        {/* Reels/Shorts safe margin box */}
        <div
          className="absolute border border-dashed border-white/60 rounded-sm"
          style={{ top: "12%", bottom: "18%", left: "7%", right: "14%" }}
        />
        <div className="absolute top-[12.5%] left-[8%] px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-mono text-white/85">
          9:16 SAFE TITLE ZONE
        </div>
        <div className="absolute bottom-[18.5%] right-[15%] px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-mono text-white/75">
          AVOIDS REELS UI
        </div>
      </div>
    );
  }

  if (aspectRatioId === "16:9") {
    return (
      <div className="absolute inset-0 pointer-events-none">
        <div
          className="absolute border border-dashed border-white/55"
          style={{ top: "8%", bottom: "10%", left: "6%", right: "6%" }}
        />
        <div className="absolute top-[8.5%] left-[6.5%] px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-mono text-white/85">
          16:9 BROADCAST SAFE (90%)
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 pointer-events-none">
      <div
        className="absolute border border-dashed border-white/55"
        style={{ top: "8%", bottom: "10%", left: "8%", right: "8%" }}
      />
      <div className="absolute top-[8.5%] left-[8.5%] px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-mono text-white/85">
        1:1 SAFE MARGIN
      </div>
    </div>
  );
}
