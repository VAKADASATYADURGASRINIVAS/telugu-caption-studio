import React, { useState } from "react";
import { Clock, Languages, Plus, Scissors, Trash2 } from "lucide-react";
import {
  formatTimecode,
  getCaptionEnglishText,
  parseTimeInput,
  roundMs,
} from "../utils/timeFormat";

export default function TimelinePanel({
  captions,
  activeCaptionId,
  captionLanguage,
  englishMode,
  audioDuration,
  currentTime,
  hasAudio,
  onSeekTo,
  onUpdateCaption,
  onSplitCaption,
  onDeleteCaption,
  onAddCaption,
  onAutoTransliterate,
}) {
  const showTelugu = captionLanguage === "telugu" || captionLanguage === "both";
  const showEnglish = captionLanguage === "english" || captionLanguage === "both";

  const modeSummary =
    captionLanguage === "telugu"
      ? "Telugu Only"
      : captionLanguage === "english"
      ? englishMode === "meaning"
        ? "English Meaning"
        : "English Phonetic"
      : englishMode === "meaning"
      ? "Telugu + Meaning"
      : "Telugu + Phonetic";

  return (
    <aside className="w-full lg:w-[376px] xl:w-[412px] shrink-0 bg-[#16191F] border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col min-h-0">
      <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Caption Timeline
          </h2>
          <p className="text-[11px] text-[#9CA3AF] mt-0.5">
            {captions.length} segment{captions.length === 1 ? "" : "s"} • {modeSummary} •{" "}
            <span className="font-mono text-[#F3F4F6]">
              {audioDuration > 0 ? `${audioDuration.toFixed(3)}s` : "0.000s"}
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={!hasAudio || audioDuration <= 0.2}
          onClick={onAddCaption}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1D2129] hover:bg-[#272D38] text-[#EAB308] border border-[#EAB308]/30 text-xs font-medium disabled:opacity-40 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Segment
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {captions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 bg-[#1D2129]/40 p-6 text-center space-y-2">
            <Clock className="w-6 h-6 text-[#9CA3AF] mx-auto" />
            <p className="text-xs text-[#F3F4F6] font-medium">No caption segments yet</p>
            <p className="text-[11px] text-[#9CA3AF]">
              Upload a Telugu audio file or click Add Segment to create timed captions.
            </p>
          </div>
        ) : (
          captions.map((cap) => (
            <CaptionSegmentCard
              key={cap.id}
              caption={cap}
              isActive={cap.id === activeCaptionId}
              showTelugu={showTelugu}
              showEnglish={showEnglish}
              captionLanguage={captionLanguage}
              englishMode={englishMode}
              audioDuration={audioDuration}
              currentTime={currentTime}
              onSeekTo={onSeekTo}
              onUpdateCaption={onUpdateCaption}
              onSplitCaption={onSplitCaption}
              onDeleteCaption={onDeleteCaption}
              onAutoTransliterate={onAutoTransliterate}
            />
          ))
        )}
      </div>
    </aside>
  );
}

function CaptionSegmentCard({
  caption,
  isActive,
  showTelugu,
  showEnglish,
  captionLanguage,
  englishMode,
  audioDuration,
  currentTime,
  onSeekTo,
  onUpdateCaption,
  onSplitCaption,
  onDeleteCaption,
  onAutoTransliterate,
}) {
  const [startDraft, setStartDraft] = useState(null);
  const [endDraft, setEndDraft] = useState(null);

  const commitTime = (field, rawValue) => {
    const parsed = parseTimeInput(rawValue);
    if (parsed === null) return;
    if (field === "start") {
      const clampedStart = roundMs(
        Math.max(0, Math.min(parsed, caption.end - 0.1, audioDuration))
      );
      onUpdateCaption(caption.id, { start: clampedStart });
    } else {
      const clampedEnd = roundMs(
        Math.min(audioDuration, Math.max(parsed, caption.start + 0.1))
      );
      onUpdateCaption(caption.id, { end: clampedEnd });
    }
  };

  const canSplit = caption.end - caption.start >= 0.3;
  const playheadInside =
    currentTime > caption.start + 0.1 && currentTime < caption.end - 0.1;
  const words = Array.isArray(caption.words) ? caption.words : [];
  const activeEnglishValue = getCaptionEnglishText(caption, englishMode);

  const handleEnglishChange = (nextVal) => {
    if (englishMode === "meaning") {
      onUpdateCaption(caption.id, {
        english_meaning: nextVal,
        english: nextVal,
      });
    } else {
      onUpdateCaption(caption.id, {
        english_phonetic: nextVal,
        english: nextVal,
      });
    }
  };

  return (
    <div
      className={`rounded-lg border transition-colors p-3 space-y-2.5 ${
        isActive
          ? "bg-[#1D2129] border-[#EAB308]/70"
          : "bg-[#1D2129]/60 border-white/[0.07] hover:border-white/15"
      }`}
    >
      {/* Segment Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => onSeekTo(caption.start)}
            title="Seek playhead to this caption"
            className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold shrink-0 transition-colors ${
              isActive
                ? "bg-[#EAB308] text-[#0E1013]"
                : "bg-[#0E1013] text-[#9CA3AF] hover:text-[#F3F4F6] border border-white/[0.08]"
            }`}
          >
            #{caption.id}
          </button>

          <input
            type="text"
            value={startDraft !== null ? startDraft : formatTimecode(caption.start)}
            onFocus={(e) => {
              setStartDraft(formatTimecode(caption.start));
              e.target.select();
            }}
            onChange={(e) => setStartDraft(e.target.value)}
            onBlur={(e) => {
              commitTime("start", e.target.value);
              setStartDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitTime("start", e.currentTarget.value);
                setStartDraft(null);
                e.currentTarget.blur();
              }
            }}
            aria-label={`Segment ${caption.id} start time`}
            className="w-[74px] bg-[#0E1013] border border-white/[0.08] focus:border-[#EAB308] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#F3F4F6] text-center focus:outline-none"
          />

          <span className="text-[10px] text-[#9CA3AF]">→</span>

          <input
            type="text"
            value={endDraft !== null ? endDraft : formatTimecode(caption.end)}
            onFocus={(e) => {
              setEndDraft(formatTimecode(caption.end));
              e.target.select();
            }}
            onChange={(e) => setEndDraft(e.target.value)}
            onBlur={(e) => {
              commitTime("end", e.target.value);
              setEndDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitTime("end", e.currentTarget.value);
                setEndDraft(null);
                e.currentTarget.blur();
              }
            }}
            aria-label={`Segment ${caption.id} end time`}
            className="w-[74px] bg-[#0E1013] border border-white/[0.08] focus:border-[#EAB308] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#F3F4F6] text-center focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {showEnglish && englishMode === "phonetic" && (
            <button
              type="button"
              onClick={() => onAutoTransliterate(caption.id, caption.telugu)}
              title="Re-generate phonetic English from Telugu"
              className="p-1.5 rounded hover:bg-[#0E1013] text-[#9CA3AF] hover:text-[#EAB308] transition-colors"
            >
              <Languages className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={!canSplit}
            onClick={() => onSplitCaption(caption.id)}
            title={
              playheadInside
                ? "Split segment at current playhead"
                : "Split segment in half"
            }
            className="p-1.5 rounded hover:bg-[#0E1013] text-[#9CA3AF] hover:text-[#F3F4F6] disabled:opacity-30 transition-colors"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onDeleteCaption(caption.id)}
            title="Delete segment"
            className="p-1.5 rounded hover:bg-[#0E1013] text-[#9CA3AF] hover:text-[#F59E0B] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Telugu Script Input */}
      {showTelugu && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#9CA3AF]">
            <span>తెలుగు Script</span>
            <button
              type="button"
              onClick={() => onSeekTo(caption.start)}
              className="hover:text-[#EAB308]"
            >
              Jump to cue
            </button>
          </div>
          <textarea
            rows={2}
            value={caption.telugu}
            onChange={(e) => onUpdateCaption(caption.id, { telugu: e.target.value })}
            placeholder="తెలుగు క్యాప్షన్ నమోదు చేయండి..."
            style={{ fontFamily: '"Noto Sans Telugu", sans-serif' }}
            className="w-full resize-none rounded-md bg-[#0E1013] border border-white/[0.08] focus:border-[#EAB308] px-2.5 py-1.5 text-[13px] text-[#F3F4F6] leading-snug focus:outline-none"
          />
        </div>
      )}

      {/* English Phonetic or Meaning Input */}
      {showEnglish && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#9CA3AF]">
            <span>
              {englishMode === "meaning"
                ? "English Meaning"
                : "English Phonetic (Telugish)"}
            </span>
            {!showTelugu && (
              <button
                type="button"
                onClick={() => onSeekTo(caption.start)}
                className="hover:text-[#EAB308]"
              >
                Jump to cue
              </button>
            )}
          </div>
          <textarea
            rows={2}
            value={activeEnglishValue}
            onChange={(e) => handleEnglishChange(e.target.value)}
            placeholder={
              englishMode === "meaning"
                ? "English meaning / translation..."
                : "English phonetic (Telugish) text..."
            }
            className="w-full resize-none rounded-md bg-[#0E1013] border border-white/[0.08] focus:border-[#EAB308] px-2.5 py-1.5 text-xs text-[#F3F4F6] leading-snug focus:outline-none"
          />
        </div>
      )}

      {/* Word-Level Audio Sync Chips (shown when Telugu or Phonetic alignment matches) */}
      {words.length > 0 && !(captionLanguage === "english" && englishMode === "meaning") && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {words.map((w, idx) => {
            const wordActive =
              currentTime >= w.start && currentTime <= w.end + 0.15;
            const chipText =
              captionLanguage === "english" ? w.english || w.word : w.word || w.english;
            return (
              <button
                key={`${w.start}-${idx}`}
                type="button"
                onClick={() => onSeekTo(w.start)}
                title={`${w.start.toFixed(2)}s → ${w.end.toFixed(2)}s`}
                className={`px-1.5 py-0.5 rounded text-[10px] transition-colors border ${
                  wordActive
                    ? "bg-[#EAB308]/25 border-[#EAB308] text-[#F3F4F6]"
                    : "bg-[#0E1013]/80 border-white/[0.06] text-[#9CA3AF] hover:text-[#F3F4F6]"
                }`}
              >
                {chipText}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
