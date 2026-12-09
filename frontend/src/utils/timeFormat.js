/**
 * Strip replacement glyphs (U+FFFD) and normalize text cleanly.
 */
export function cleanCaptionGlyphs(text) {
  return String(text ?? "")
    .normalize("NFC")
    .replace(/\uFFFD/g, "");
}

/**
 * Format seconds into MM:SS.mmm (millisecond precision for studio sync).
 */
export function formatTimecode(seconds) {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalMs = Math.round(safe * 1000);
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(
    ms
  ).padStart(3, "0")}`;
}

/**
 * Format seconds into compact MM:SS.d for timeline rulers.
 */
export function formatCompactTime(seconds) {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

/**
 * Round to exact 3 decimal places (millisecond precision).
 */
export function roundMs(seconds) {
  return Math.round((Number(seconds) || 0) * 1000) / 1000;
}

/**
 * Parse numeric seconds or MM:SS.mmm string into seconds.
 */
export function parseTimeInput(rawValue) {
  if (typeof rawValue === "number") {
    return Number.isFinite(rawValue) ? rawValue : null;
  }
  const str = String(rawValue || "").trim();
  if (!str) return null;

  if (str.includes(":")) {
    const parts = str.split(":");
    if (parts.length !== 2) return null;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0) {
      return null;
    }
    return roundMs(mins * 60 + secs);
  }

  const numeric = Number(str);
  return Number.isFinite(numeric) && numeric >= 0 ? roundMs(numeric) : null;
}

/**
 * Pick the active English string (phonetic vs meaning) for a caption segment.
 */
export function getCaptionEnglishText(caption, englishMode = "phonetic") {
  if (!caption) return "";
  if (englishMode === "meaning") {
    return cleanCaptionGlyphs(
      caption.english_meaning || caption.english || caption.english_phonetic || ""
    );
  }
  return cleanCaptionGlyphs(
    caption.english_phonetic || caption.english || caption.english_meaning || ""
  );
}

/**
 * Strictly clamp all caption segments and word timings inside [0, duration].
 */
export function clampCaptionsToDuration(captions, duration) {
  if (!Array.isArray(captions) || !Number.isFinite(duration) || duration <= 0) {
    return [];
  }

  const maxDur = roundMs(duration);
  const normalized = [];

  for (let i = 0; i < captions.length; i += 1) {
    const item = captions[i];
    const start = roundMs(Math.max(0, Math.min(Number(item.start) || 0, maxDur)));
    const end = roundMs(Math.max(start, Math.min(Number(item.end) || 0, maxDur)));
    if (end - start < 0.05) {
      continue;
    }

    const words = Array.isArray(item.words)
      ? item.words
          .map((w) => {
            const wStart = roundMs(
              Math.max(start, Math.min(Number(w.start) || start, end))
            );
            const wEnd = roundMs(
              Math.max(wStart, Math.min(Number(w.end) || end, end))
            );
            return {
              word: cleanCaptionGlyphs(w.word ?? ""),
              english: cleanCaptionGlyphs(w.english ?? ""),
              start: wStart,
              end: wEnd,
            };
          })
          .filter((w) => (w.word.trim() || w.english.trim()) && w.end >= w.start)
      : [];

    const englishPhonetic = cleanCaptionGlyphs(
      item.english_phonetic ?? item.english ?? ""
    );
    const englishMeaning = cleanCaptionGlyphs(
      item.english_meaning ?? item.english ?? ""
    );

    normalized.push({
      ...item,
      id: item.id ?? i + 1,
      start,
      end,
      telugu: cleanCaptionGlyphs(item.telugu ?? ""),
      english: cleanCaptionGlyphs(item.english ?? englishPhonetic),
      english_phonetic: englishPhonetic,
      english_meaning: englishMeaning,
      words,
    });
  }

  normalized.sort((a, b) => a.start - b.start || a.end - b.end);
  return normalized.map((cap, idx) => ({ ...cap, id: idx + 1 }));
}

/**
 * Keep word-level timings aligned when a user manually edits Telugu or English text.
 */
export function syncWordsAfterTextEdit(caption, field, newText) {
  const cleaned = cleanCaptionGlyphs(newText);
  const tokens = cleaned.trim().split(/\s+/).filter(Boolean);
  const existingWords = Array.isArray(caption.words) ? caption.words : [];

  if (tokens.length === 0) {
    return [];
  }

  if (existingWords.length === tokens.length) {
    return existingWords.map((w, idx) => ({
      ...w,
      [field === "telugu" ? "word" : "english"]: tokens[idx],
    }));
  }

  const rangeStart = existingWords.length > 0 ? existingWords[0].start : caption.start;
  const rangeEnd =
    existingWords.length > 0 ? existingWords[existingWords.length - 1].end : caption.end;
  const span = Math.max(0.1, rangeEnd - rangeStart);
  const step = span / tokens.length;

  const otherTokens = cleanCaptionGlyphs(
    field === "telugu" ? caption.english_phonetic || caption.english || "" : caption.telugu || ""
  )
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return tokens.map((tok, idx) => {
    const start = roundMs(rangeStart + idx * step);
    const end = roundMs(Math.min(rangeEnd, rangeStart + (idx + 1) * step));
    const fallbackOther = otherTokens[idx] || tok;
    return {
      word: field === "telugu" ? tok : fallbackOther,
      english: field === "english" ? tok : fallbackOther,
      start,
      end: Math.max(start + 0.02, end),
    };
  });
}

/**
 * Match active caption & concise 3-6 word window against exact audio.currentTime.
 * Uses strict word.start <= currentTime && currentTime <= word.end + 0.15 when words exist,
 * with segment [start, end] fallback for segments without word timings.
 */
export function resolveActiveWordSync(
  captions,
  currentTime,
  englishMode = "phonetic"
) {
  if (!Array.isArray(captions) || captions.length === 0) {
    return {
      caption: null,
      teluguText: "",
      englishText: "",
      activeWordIndex: -1,
      activeEnglishWordIndex: -1,
      teluguTokens: [],
      englishTokens: [],
    };
  }

  let matchedCap = null;
  let matchedWordGlobalIdx = -1;

  for (let c = 0; c < captions.length; c += 1) {
    const cap = captions[c];
    const words = Array.isArray(cap.words) ? cap.words : [];
    if (words.length === 0) continue;

    for (let w = 0; w < words.length; w += 1) {
      const wordItem = words[w];
      if (currentTime >= wordItem.start && currentTime <= wordItem.end + 0.15) {
        matchedCap = cap;
        matchedWordGlobalIdx = w;
      }
    }
  }

  if (!matchedCap) {
    for (let c = 0; c < captions.length; c += 1) {
      const cap = captions[c];
      if (currentTime >= cap.start && currentTime <= cap.end) {
        matchedCap = cap;
        const capWords = Array.isArray(cap.words) ? cap.words : [];
        // Keep the nearest preceding/current word window active across brief intra-phrase breaths
        for (let w = 0; w < capWords.length; w += 1) {
          if (currentTime >= capWords[w].start) {
            matchedWordGlobalIdx = w;
          }
        }
      }
    }
  }

  if (!matchedCap) {
    return {
      caption: null,
      teluguText: "",
      englishText: "",
      activeWordIndex: -1,
      activeEnglishWordIndex: -1,
      teluguTokens: [],
      englishTokens: [],
    };
  }

  const words = Array.isArray(matchedCap.words) ? matchedCap.words : [];
  if (words.length === 0) {
    const tText = cleanCaptionGlyphs(matchedCap.telugu).trim();
    const eText = getCaptionEnglishText(matchedCap, englishMode).trim();
    return {
      caption: matchedCap,
      teluguText: tText,
      englishText: eText,
      activeWordIndex: -1,
      activeEnglishWordIndex: -1,
      teluguTokens: tText ? tText.split(/\s+/) : [],
      englishTokens: eText ? eText.split(/\s+/) : [],
    };
  }

  const chunkSize = 5;
  const safeWordIdx = Math.max(0, matchedWordGlobalIdx);
  const windowStart = Math.floor(safeWordIdx / chunkSize) * chunkSize;
  let windowEnd = Math.min(words.length, windowStart + chunkSize);

  if (words.length - windowEnd === 1 && windowEnd - windowStart < 6) {
    windowEnd = words.length;
  }

  const sliceWords = words.slice(windowStart, windowEnd);
  const localActiveIdx =
    matchedWordGlobalIdx >= windowStart && matchedWordGlobalIdx < windowEnd
      ? matchedWordGlobalIdx - windowStart
      : -1;

  const teluguTokens = sliceWords
    .map((w) => cleanCaptionGlyphs(w.word).trim())
    .filter(Boolean);

  if (englishMode === "meaning") {
    const meaningText = getCaptionEnglishText(matchedCap, "meaning").trim();
    return {
      caption: matchedCap,
      teluguText: teluguTokens.join(" "),
      englishText: meaningText,
      activeWordIndex: localActiveIdx,
      activeEnglishWordIndex: -1,
      teluguTokens,
      englishTokens: meaningText ? meaningText.split(/\s+/) : [],
    };
  }

  const englishTokens = sliceWords
    .map((w) => cleanCaptionGlyphs(w.english || w.word).trim())
    .filter(Boolean);

  return {
    caption: matchedCap,
    teluguText: teluguTokens.join(" "),
    englishText: englishTokens.join(" "),
    activeWordIndex: localActiveIdx,
    activeEnglishWordIndex: localActiveIdx,
    teluguTokens,
    englishTokens,
  };
}
