import {
  ENGLISH_FONTS,
  getFontLoadTargets,
  getFontStack,
  sanitizeChromaSafeColor,
  TELUGU_FONTS,
} from "../constants/studioPresets";
import { resolveActiveWordSync } from "./timeFormat";

const graphemeSegmenter =
  typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function splitGraphemes(text) {
  if (!graphemeSegmenter) {
    return Array.from(String(text || ""));
  }
  return Array.from(graphemeSegmenter.segment(String(text || "")), (s) => s.segment);
}

/**
 * Preload curated Telugu and English studio Google Fonts into the browser font cache
 * so canvas rendering reflects chosen fonts immediately without fallback.
 */
export async function preloadStudioFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  const loads = [];
  for (const f of TELUGU_FONTS) {
    for (const target of f.loadFonts || [f.id]) {
      for (const w of f.weights) {
        loads.push(document.fonts.load(`${w} 48px "${target}"`).catch(() => null));
      }
    }
  }
  for (const f of ENGLISH_FONTS) {
    for (const target of f.loadFonts || [f.id]) {
      for (const w of f.weights) {
        loads.push(document.fonts.load(`${w} 36px "${target}"`).catch(() => null));
      }
    }
  }
  await Promise.allSettled(loads);
  await document.fonts.ready;
}

/**
 * Ensure active primary and preset-secondary fonts are loaded before drawing/exporting.
 */
export async function ensureFontsLoaded(
  teluguStyle,
  englishStyle,
  captionLanguage = "telugu",
  fx = null
) {
  if (typeof document === "undefined" || !document.fonts) return;
  const jobs = [];
  const needTelugu = captionLanguage === "telugu" || captionLanguage === "both";
  const needEnglish = captionLanguage === "english" || captionLanguage === "both";

  if (needTelugu && teluguStyle?.enabled) {
    const tSize = teluguStyle.fontSize || 56;
    const tWeight = teluguStyle.fontWeight || 700;
    for (const target of getFontLoadTargets(teluguStyle.fontFamily, true)) {
      jobs.push(
        document.fonts.load(`${tWeight} ${tSize}px "${target}"`).catch(() => null)
      );
    }
  }
  if (needEnglish && englishStyle?.enabled) {
    const eSize = englishStyle.fontSize || 34;
    const eWeight = englishStyle.fontWeight || 600;
    for (const target of getFontLoadTargets(englishStyle.fontFamily, false)) {
      jobs.push(
        document.fonts.load(`${eWeight} ${eSize}px "${target}"`).catch(() => null)
      );
    }
  }

  const extraFonts = [
    fx?.secondaryFontFamily,
    fx?.secondaryTeluguFont,
    ...(Array.isArray(fx?.extraLoadFonts) ? fx.extraLoadFonts : []),
  ].filter(Boolean);

  for (const extraName of extraFonts) {
    jobs.push(document.fonts.load(`400 42px "${extraName}"`).catch(() => null));
    jobs.push(document.fonts.load(`700 42px "${extraName}"`).catch(() => null));
  }

  await Promise.allSettled(jobs);
  await document.fonts.ready;
}

function hexToRgba(hex, alpha = 1) {
  const safeHex = sanitizeChromaSafeColor(hex, "#111318");
  const clean = safeHex.replace("#", "");
  if (clean.length !== 6) return `rgba(17, 19, 24, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * Compute readable contrasting ink (#111827 or #FFFFFF) against any chroma-safe pill/badge color.
 */
function getContrastingInk(hex, fallback = "#111827") {
  const clean = sanitizeChromaSafeColor(hex, "#FACC15").replace("#", "");
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return fallback;
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma > 0.62 ? "#111827" : "#FFFFFF";
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
  }
  ctx.closePath();
}

function applyCanvasSpacing(ctx, letterSpacingPx, wordSpacingPx) {
  if ("letterSpacing" in ctx) {
    ctx.letterSpacing = `${Number(letterSpacingPx) || 0}px`;
  }
  if ("wordSpacing" in ctx) {
    ctx.wordSpacing = `${Number(wordSpacingPx) || 0}px`;
  }
}

export function wrapCanvasTokens(ctx, tokens, maxWidth) {
  const cleanTokens = (tokens || []).map((t) => String(t).trim()).filter(Boolean);
  if (cleanTokens.length === 0) return [];

  const lines = [];
  let currentTokens = [];

  for (let idx = 0; idx < cleanTokens.length; idx += 1) {
    const rawWord = cleanTokens[idx];
    const candidateText = [...currentTokens.map((t) => t.text), rawWord].join(" ");
    if (ctx.measureText(candidateText).width <= maxWidth) {
      currentTokens.push({ text: rawWord, wordIndex: idx });
    } else {
      if (currentTokens.length > 0) {
        lines.push(currentTokens);
        currentTokens = [];
      }
      if (ctx.measureText(rawWord).width <= maxWidth) {
        currentTokens.push({ text: rawWord, wordIndex: idx });
      } else {
        let chunk = "";
        for (const g of splitGraphemes(rawWord)) {
          if (ctx.measureText(chunk + g).width > maxWidth && chunk) {
            lines.push([{ text: chunk, wordIndex: idx }]);
            chunk = g;
          } else {
            chunk += g;
          }
        }
        if (chunk) {
          currentTokens.push({ text: chunk, wordIndex: idx });
        }
      }
    }
  }
  if (currentTokens.length > 0) {
    lines.push(currentTokens);
  }

  return lines;
}

function applyTextTransform(text, transform) {
  if (!text) return "";
  if (transform === "uppercase") return text.toUpperCase();
  if (transform === "lowercase") return text.toLowerCase();
  if (transform === "capitalize") {
    return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return text;
}

export function findActiveCaption(captions, currentTime, englishMode = "phonetic") {
  return resolveActiveWordSync(captions, currentTime, englishMode).caption;
}

/**
 * Deterministic timestamp-driven motion state for both live preview & offline capture,
 * supporting customizable speed and motion intensity multipliers.
 */
function resolveAnimationState(
  animationId,
  syncState,
  currentTime,
  canvasWidth,
  canvasHeight,
  settleIdleAtZero = false,
  animationSpeed = 1,
  animationIntensity = 1
) {
  const base = {
    animationId: animationId || "none",
    alpha: 1,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    blurPx: 0,
    typewriterRatio: 1,
    activeWordPopScale: 1,
    activeWordHopY: 0,
    progressiveReveal: false,
    progressRatio: 1,
  };

  const cap = syncState?.caption;
  if (!cap || !animationId || animationId === "none") {
    return base;
  }

  const speed = clamp(Number(animationSpeed) || 1, 0.35, 3.0);
  const intensity = clamp(Number(animationIntensity) || 1, 0.2, 2.5);
  const unit = Math.min(canvasWidth, canvasHeight) / 1080;
  const segStart = Number(cap.start) || 0;
  const segEnd = Number(cap.end) || segStart + 1;
  const segDur = Math.max(0.2, segEnd - segStart);
  const rawElapsed = Math.max(0, currentTime - segStart);
  const remaining = Math.max(0, segEnd - currentTime);

  // If paused right at 0.000s before starting playback/export, settle entry motion so preview is visible
  const settledElapsed =
    settleIdleAtZero && rawElapsed < 0.02
      ? Math.min(segDur * 0.6, 0.35)
      : rawElapsed * speed;

  switch (animationId) {
    case "smooth-fade": {
      const fadeIn = Math.min(0.26, segDur * 0.35);
      const fadeOut = Math.min(0.14, segDur * 0.2);
      const aIn = easeOutCubic(settledElapsed / Math.max(0.05, fadeIn));
      const aOut = remaining < fadeOut ? clamp(remaining / fadeOut, 0, 1) : 1;
      return { ...base, alpha: clamp(aIn * aOut, 0, 1) };
    }
    case "slide-up": {
      const p = easeOutCubic(settledElapsed / Math.min(0.28, segDur * 0.45));
      return {
        ...base,
        offsetY: (1 - p) * 48 * unit * intensity,
        alpha: clamp(settledElapsed / 0.14 + (settleIdleAtZero ? 1 : 0), 0, 1),
      };
    }
    case "slide-right": {
      const p = easeOutCubic(settledElapsed / Math.min(0.28, segDur * 0.45));
      return {
        ...base,
        offsetX: -(1 - p) * 76 * unit * intensity,
        alpha: clamp(settledElapsed / 0.14 + (settleIdleAtZero ? 1 : 0), 0, 1),
      };
    }
    case "bounce-up": {
      const p = easeOutBack(settledElapsed / Math.min(0.32, segDur * 0.5));
      return {
        ...base,
        offsetY: (1 - p) * 58 * unit * intensity,
        scale: 1 + (-0.1 + 0.1 * p) * intensity,
        alpha: clamp(settledElapsed / 0.12 + (settleIdleAtZero ? 1 : 0), 0, 1),
      };
    }
    case "scale-fade": {
      const p = easeOutCubic(settledElapsed / Math.min(0.26, segDur * 0.4));
      return {
        ...base,
        scale: Math.max(0.4, 1 - 0.22 * (1 - p) * intensity),
        alpha: clamp(p, 0, 1),
      };
    }
    case "scale-rotation-snap": {
      const p = easeOutBack(settledElapsed / Math.min(0.3, segDur * 0.45));
      return {
        ...base,
        scale: Math.max(0.4, 1 - 0.28 * (1 - p) * intensity),
        rotation: (1 - clamp(p, 0, 1.06)) * -0.14 * intensity,
        alpha: clamp(settledElapsed / 0.12 + (settleIdleAtZero ? 1 : 0), 0, 1),
      };
    }
    case "blur-in": {
      const p = easeOutCubic(settledElapsed / Math.min(0.3, segDur * 0.45));
      return {
        ...base,
        blurPx: Math.max(0, (1 - p) * 14 * unit * intensity),
        scale: Math.max(0.7, 1 - 0.05 * (1 - p) * intensity),
        alpha: clamp(p, 0, 1),
      };
    }
    case "color-bounce": {
      const words = Array.isArray(cap.words) ? cap.words : [];
      let wordStart = segStart;
      for (const w of words) {
        if (currentTime >= w.start && currentTime <= w.end + 0.15) {
          wordStart = w.start;
        }
      }
      const wordElapsed = Math.max(0, (currentTime - wordStart) * speed);
      const decay = Math.exp(-wordElapsed * 10);
      return {
        ...base,
        activeWordPopScale:
          settleIdleAtZero && currentTime <= 0.001
            ? 1 + 0.08 * intensity
            : 1 + 0.13 * intensity * decay,
        activeWordHopY:
          settleIdleAtZero && currentTime <= 0.001
            ? -4 * unit * intensity
            : -11 * unit * intensity * decay,
      };
    }
    case "typewriter": {
      const dur = Math.max(0.22, (segDur * 0.75) / speed);
      const ratio =
        settleIdleAtZero && currentTime <= 0.001
          ? 0.72
          : clamp(rawElapsed / dur, 0.04, 1);
      return {
        ...base,
        typewriterRatio: ratio,
      };
    }
    case "by-word": {
      const progressRatio =
        settleIdleAtZero && currentTime <= 0.001
          ? 0.65
          : clamp((rawElapsed * speed) / segDur, 0, 1);
      return {
        ...base,
        progressiveReveal: true,
        progressRatio,
      };
    }
    default:
      return base;
  }
}

/**
 * Reveal graphemes cleanly across tokens without slicing multi-codepoint Telugu syllables.
 */
function applyTypewriterToTokens(tokenObjs, ratio) {
  if (!tokenObjs || tokenObjs.length === 0 || ratio >= 0.995) {
    return tokenObjs;
  }
  const perTokenGraphemes = tokenObjs.map((t) => ({
    wordIndex: t.wordIndex,
    graphemes: splitGraphemes(t.text),
  }));
  const totalGraphemes = perTokenGraphemes.reduce((sum, item) => sum + item.graphemes.length, 0);
  if (totalGraphemes <= 0) return tokenObjs;

  let remaining = Math.max(1, Math.round(totalGraphemes * ratio));
  const out = [];
  for (const item of perTokenGraphemes) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, item.graphemes.length);
    const partial = item.graphemes.slice(0, take).join("");
    if (partial) {
      out.push({ wordIndex: item.wordIndex, text: partial });
    }
    remaining -= take;
  }
  return out;
}

function buildFontString(fontFamily, weight, size, italic = false) {
  const prefix = italic ? "italic " : "";
  return `${prefix}${weight} ${size}px ${fontFamily}`;
}

/**
 * Construct structured visual rows supporting standard, stacked, trio lockup,
 * staircase, scatter, script duo, and magazine layouts.
 */
function buildStyledLayout(
  ctx,
  rawTokens,
  style,
  fx,
  canvasWidth,
  canvasHeight,
  transform = "none",
  isTelugu = false,
  animState = {}
) {
  if (!style?.enabled || !rawTokens || rawTokens.length === 0) return null;

  const baseTokenObjs = rawTokens
    .map((text, idx) => ({
      text: applyTextTransform(String(text || "").trim(), transform),
      wordIndex: idx,
    }))
    .filter((t) => t.text.length > 0);

  if (baseTokenObjs.length === 0) return null;

  const tokenObjs =
    animState.typewriterRatio < 0.995
      ? applyTypewriterToTokens(baseTokenObjs, animState.typewriterRatio)
      : baseTokenObjs;

  const unitScale = Math.min(canvasWidth, canvasHeight) / 1080;
  const baseFontSize = Math.max(16, Math.round((style.fontSize || 48) * unitScale));
  const baseWeight = style.fontWeight || 600;
  const primaryFontStack = getFontStack(style.fontFamily, isTelugu);
  const secondaryFontId = isTelugu
    ? fx?.secondaryTeluguFont || style.fontFamily
    : fx?.secondaryFontFamily || style.fontFamily;
  const secondaryFontStack = getFontStack(secondaryFontId, isTelugu);

  const layoutMode = fx?.layoutMode || "standard";
  const maxWidth = canvasWidth * (canvasWidth > canvasHeight ? 0.8 : 0.86);
  const baseItalic = Boolean(fx?.italic);
  const scatterAngles = [-0.065, 0.055, -0.048, 0.068, -0.038];
  const scatterYOffsets = [-8, 7, -5, 9, -4];

  let rowSpecs = [];

  if (layoutMode === "kinetic-stack" && tokenObjs.length >= 2) {
    // 2 to 3 punchy centered rows scaling key line aggressively
    const rows =
      tokenObjs.length === 2
        ? [[tokenObjs[0]], [tokenObjs[1]]]
        : tokenObjs.length === 3
        ? [[tokenObjs[0]], [tokenObjs[1]], [tokenObjs[2]]]
        : tokenObjs.length === 4
        ? [[tokenObjs[0], tokenObjs[1]], [tokenObjs[2], tokenObjs[3]]]
        : [
            tokenObjs.slice(0, 2),
            tokenObjs.slice(2, Math.max(3, tokenObjs.length - 1)),
            tokenObjs.slice(Math.max(3, tokenObjs.length - 1)),
          ];

    const focusIdx = rows.length >= 3 ? 1 : rows.length - 1;
    rowSpecs = rows.map((rowTokens, rIdx) => ({
      tokens: rowTokens,
      fontSize: Math.round(baseFontSize * (rIdx === focusIdx ? 1.24 : 0.84)),
      fontStack: primaryFontStack,
      fontWeight: baseWeight,
      italic: baseItalic,
      offsetX: 0,
      offsetYExtra: 0,
      rowRotation: 0,
      accentTint: rIdx === focusIdx,
      letterSpacing: style.letterSpacing,
    }));
  } else if (layoutMode === "trio-lockup" && tokenObjs.length >= 2) {
    const row1 = [tokenObjs[0]];
    const row2 =
      tokenObjs.length >= 3 ? tokenObjs.slice(1, tokenObjs.length - 1) : [tokenObjs[1]];
    const row3 = tokenObjs.length >= 3 ? [tokenObjs[tokenObjs.length - 1]] : [];

    rowSpecs.push({
      tokens: isTelugu ? row1 : row1.map((t) => ({ ...t, text: t.text.toUpperCase() })),
      fontSize: Math.max(16, Math.round(baseFontSize * 0.68)),
      fontStack: primaryFontStack,
      fontWeight: baseWeight,
      italic: false,
      offsetX: 0,
      offsetYExtra: 0,
      rowRotation: 0,
      accentTint: false,
      letterSpacing: (Number(style.letterSpacing) || 0) + 2,
    });
    rowSpecs.push({
      tokens: row2,
      fontSize: Math.round(baseFontSize * 1.28),
      fontStack: primaryFontStack,
      fontWeight: baseWeight,
      italic: baseItalic,
      offsetX: 0,
      offsetYExtra: 0,
      rowRotation: 0,
      accentTint: false,
      letterSpacing: style.letterSpacing,
    });
    if (row3.length > 0) {
      rowSpecs.push({
        tokens: row3,
        fontSize: Math.round(baseFontSize * 0.94),
        fontStack: secondaryFontStack,
        fontWeight: 400,
        italic: !isTelugu && secondaryFontId === style.fontFamily,
        offsetX: 0,
        offsetYExtra: -2 * unitScale,
        rowRotation: -0.025,
        accentTint: true,
        letterSpacing: style.letterSpacing,
      });
    }
  } else if (layoutMode === "word-stairs" || layoutMode === "typo-stairs") {
    const items = tokenObjs.slice(0, 5);
    const totalSteps = Math.max(1, items.length - 1);
    const stepSpanX = Math.min(canvasWidth * 0.24, 190 * unitScale);
    rowSpecs = items.map((tok, idx) => {
      const progress = totalSteps > 0 ? idx / totalSteps - 0.5 : 0;
      const isAlt = layoutMode === "typo-stairs" && idx % 2 === 1;
      return {
        tokens: [tok],
        fontSize: Math.round(
          baseFontSize * (isAlt ? 0.92 : layoutMode === "word-stairs" ? 0.98 : 1.12)
        ),
        fontStack: isAlt ? secondaryFontStack : primaryFontStack,
        fontWeight: isAlt ? 700 : baseWeight,
        italic: isAlt && !isTelugu,
        offsetX: Math.round(progress * stepSpanX * 1.4),
        offsetYExtra: 0,
        rowRotation: 0,
        accentTint: isAlt,
        letterSpacing: style.letterSpacing,
      };
    });
  } else if (layoutMode === "script-duo" && tokenObjs.length >= 2) {
    const splitAt = Math.max(1, Math.ceil(tokenObjs.length * 0.55));
    const head = tokenObjs.slice(0, splitAt);
    const tail = tokenObjs.slice(splitAt);
    rowSpecs.push({
      tokens: head,
      fontSize: Math.round(baseFontSize * 0.96),
      fontStack: primaryFontStack,
      fontWeight: baseWeight,
      italic: false,
      offsetX: 0,
      offsetYExtra: 0,
      rowRotation: 0,
      accentTint: false,
      letterSpacing: style.letterSpacing,
    });
    if (tail.length > 0) {
      rowSpecs.push({
        tokens: tail,
        fontSize: Math.round(baseFontSize * 1.14),
        fontStack: secondaryFontStack,
        fontWeight: 400,
        italic: false,
        offsetX: 0,
        offsetYExtra: -2 * unitScale,
        rowRotation: -0.035,
        accentTint: true,
        letterSpacing: style.letterSpacing,
      });
    }
  } else if (layoutMode === "magazine" && tokenObjs.length >= 2) {
    const kicker = [tokenObjs[0]];
    const headline = tokenObjs.slice(1);
    rowSpecs.push({
      tokens: isTelugu ? kicker : kicker.map((t) => ({ ...t, text: t.text.toUpperCase() })),
      fontSize: Math.max(15, Math.round(baseFontSize * 0.56)),
      fontStack: secondaryFontStack,
      fontWeight: 700,
      italic: false,
      offsetX: 0,
      offsetYExtra: 0,
      rowRotation: 0,
      accentTint: true,
      letterSpacing: 3,
    });
    ctx.save();
    ctx.font = buildFontString(primaryFontStack, baseWeight, baseFontSize, false);
    const wrappedHead = wrapCanvasTokens(
      ctx,
      headline.map((h) => h.text),
      maxWidth
    ).map((line) =>
      line.map((item) => ({
        text: item.text,
        wordIndex: headline[item.wordIndex]?.wordIndex ?? item.wordIndex,
      }))
    );
    ctx.restore();
    for (const line of wrappedHead) {
      rowSpecs.push({
        tokens: line,
        fontSize: baseFontSize,
        fontStack: primaryFontStack,
        fontWeight: baseWeight,
        italic: false,
        offsetX: 0,
        offsetYExtra: 0,
        rowRotation: 0,
        accentTint: false,
        letterSpacing: style.letterSpacing,
      });
    }
  } else {
    // Standard OR word-scatter horizontal wrap
    ctx.save();
    ctx.font = buildFontString(primaryFontStack, baseWeight, baseFontSize, baseItalic);
    applyCanvasSpacing(ctx, style.letterSpacing, style.wordSpacing);
    const wrapped = wrapCanvasTokens(
      ctx,
      tokenObjs.map((t) => t.text),
      maxWidth
    );
    ctx.restore();

    rowSpecs = wrapped.map((line) => ({
      tokens: line.map((item) => ({
        text: item.text,
        wordIndex: tokenObjs[item.wordIndex]?.wordIndex ?? item.wordIndex,
      })),
      fontSize: baseFontSize,
      fontStack: primaryFontStack,
      fontWeight: baseWeight,
      italic: baseItalic,
      offsetX: 0,
      offsetYExtra: 0,
      rowRotation: 0,
      accentTint: false,
      letterSpacing: style.letterSpacing,
      isScatter: layoutMode === "word-scatter",
      scatterAngles,
      scatterYOffsets: scatterYOffsets.map((v) => v * unitScale),
    }));
  }

  if (rowSpecs.length === 0) return null;

  const lineHeightRatio = Math.max(0.95, Math.min(1.8, Number(style.lineHeight) || 1.24));
  let totalHeight = 0;
  let maxRowWidth = 0;

  ctx.save();
  for (const row of rowSpecs) {
    row.fontString = buildFontString(row.fontStack, row.fontWeight, row.fontSize, row.italic);
    ctx.font = row.fontString;
    applyCanvasSpacing(ctx, row.letterSpacing ?? style.letterSpacing, style.wordSpacing);
    const text = row.tokens.map((t) => t.text).join(" ");
    row.lineText = text;
    row.lineWidth = ctx.measureText(text).width;
    row.lineHeight = Math.round(row.fontSize * lineHeightRatio);
    totalHeight += row.lineHeight;
    maxRowWidth = Math.max(maxRowWidth, row.lineWidth + Math.abs(row.offsetX || 0) * 2);
  }
  ctx.restore();

  const anchorX = clamp(
    canvasWidth * (0.5 + (Number(style.xOffsetPct) || 0) / 100),
    canvasWidth * 0.12,
    canvasWidth * 0.88
  );
  const textAlign = style.textAlign || "center";
  const centerY = canvasHeight * ((style.yPct ?? 74) / 100);
  const topY = centerY - totalHeight / 2;

  let cursorY = topY;
  for (const row of rowSpecs) {
    row.centerY = cursorY + row.lineHeight / 2 + (row.offsetYExtra || 0);
    cursorY += row.lineHeight;
  }

  return {
    rows: rowSpecs,
    fontSize: baseFontSize,
    blockHeight: totalHeight,
    maxLineWidth: maxRowWidth,
    anchorX,
    textAlign,
    centerY,
    topY,
    bottomY: topY + totalHeight,
    style,
    unitScale,
  };
}

function pickActiveHighlightColor(style) {
  if (style?.highlightColor) {
    return sanitizeChromaSafeColor(style.highlightColor, "#FACC15");
  }
  const baseColor = sanitizeChromaSafeColor(style?.color, "#FFFFFF").toUpperCase();
  if (
    baseColor === "#FDE047" ||
    baseColor === "#FACC15" ||
    baseColor === "#EAB308" ||
    baseColor === "#F59E0B"
  ) {
    return "#FFFFFF";
  }
  return "#FACC15";
}

function drawUnderlineDecoration(
  ctx,
  underlineStyle,
  color,
  xLeft,
  xRight,
  baselineY,
  unitScale
) {
  if (!underlineStyle || underlineStyle === "none" || xRight <= xLeft) return;
  const safeColor = sanitizeChromaSafeColor(color, "#F59E0B");
  ctx.save();
  ctx.strokeStyle = safeColor;
  ctx.fillStyle = safeColor;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const width = xRight - xLeft;
  const y = baselineY;

  if (underlineStyle === "wiggle") {
    ctx.lineWidth = Math.max(3, Math.round(5 * unitScale));
    ctx.beginPath();
    const waves = Math.max(4, Math.round(width / (34 * unitScale)));
    const step = width / waves;
    const amp = 4.5 * unitScale;
    ctx.moveTo(xLeft, y);
    for (let i = 0; i < waves; i += 1) {
      const sx = xLeft + i * step;
      const mx = sx + step / 2;
      const ex = sx + step;
      const dir = i % 2 === 0 ? -1 : 1;
      ctx.quadraticCurveTo(mx, y + dir * amp, ex, y);
    }
    ctx.stroke();
  } else if (underlineStyle === "hand") {
    ctx.lineWidth = Math.max(3, Math.round(5.5 * unitScale));
    ctx.beginPath();
    ctx.moveTo(xLeft, y + 2 * unitScale);
    ctx.quadraticCurveTo(xLeft + width * 0.5, y - 3.5 * unitScale, xRight, y + 1 * unitScale);
    ctx.stroke();
  } else if (underlineStyle === "marker") {
    ctx.globalAlpha = 0.78;
    const barH = Math.max(6, Math.round(11 * unitScale));
    drawRoundedRect(ctx, xLeft - 4 * unitScale, y - barH * 0.55, width + 8 * unitScale, barH, 4);
    ctx.fill();
  } else if (underlineStyle === "double") {
    ctx.lineWidth = Math.max(2, Math.round(2.5 * unitScale));
    ctx.beginPath();
    ctx.moveTo(xLeft, y);
    ctx.lineTo(xRight, y);
    ctx.moveTo(xLeft + width * 0.12, y + 6 * unitScale);
    ctx.lineTo(xRight - width * 0.12, y + 6 * unitScale);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw styled caption block with optional word chips, paper tags, active box,
 * outer glow halo, 3D solid extrusion, stroke outline, gradient/hollow fill,
 * and hand-drawn underline effects.
 */
function drawStyledBlock(
  ctx,
  layout,
  canvasWidth,
  containerMode,
  fx = {},
  activeWordIndex = -1,
  highlightActiveWord = true,
  animState = {}
) {
  if (!layout) return;

  const { rows, style, unitScale, anchorX, textAlign, maxLineWidth } = layout;
  const wordHighlightMode = fx?.wordHighlightMode || "color";
  const highlightWordEnabled = fx?.highlightWord !== false && highlightActiveWord;
  const highlightAccentLine = Boolean(fx?.highlightAccentLine);
  const highlightPillBg =
    fx?.highlightPillBg !== undefined
      ? Boolean(fx.highlightPillBg)
      : wordHighlightMode === "active-box" ||
        wordHighlightMode === "chip" ||
        wordHighlightMode === "paper-tag";

  const effectiveMode =
    wordHighlightMode === "color" && highlightPillBg ? "active-box" : wordHighlightMode;

  const extrudeDepth = Math.max(0, Number(fx?.extrudeDepth) || 0);
  const shadowColorHex = fx?.shadowColor || style.shadowColor || "#000000";
  const shadowRgba = hexToRgba(shadowColorHex, 0.9);
  const safeExtrudeColor = sanitizeChromaSafeColor(
    fx?.extrudeColor || shadowColorHex || "#090B0E",
    "#090B0E"
  );
  const highlightColor = pickActiveHighlightColor(style);
  const rawGlow = fx?.glowColor ? sanitizeChromaSafeColor(fx.glowColor, highlightColor) : "";
  const safeGlowColor = highlightAccentLine && glowNeedsHighlight(fx) ? highlightColor : rawGlow;
  const glowBlur = Math.max(0, Number(fx?.glowBlur) || 0);
  const hollowFill = Boolean(fx?.hollowFill);
  const gradientColors =
    Array.isArray(fx?.gradientColors) && fx.gradientColors.length >= 2
      ? fx.gradientColors.map((c) => sanitizeChromaSafeColor(c, "#FACC15"))
      : null;

  const baseColor = sanitizeChromaSafeColor(style.color, "#FFFFFF");
  const safeStrokeColor = sanitizeChromaSafeColor(style.strokeColor, "#0B0D10");
  const strokeWidth = Math.max(0, Number(style.strokeWidth) || 0) * unitScale;
  const activeUnderlineColor = highlightAccentLine
    ? highlightColor
    : sanitizeChromaSafeColor(fx?.underlineColor || highlightColor, highlightColor);

  const totalTokensInBlock = rows.reduce((sum, r) => sum + r.tokens.length, 0);
  const maxProgIdx =
    animState.progressiveReveal && effectiveMode === "color"
      ? activeWordIndex >= 0
        ? activeWordIndex
        : Math.max(0, Math.floor((animState.progressRatio || 1) * Math.max(1, totalTokensInBlock)))
      : Infinity;

  const safeMarginX = canvasWidth * 0.06;

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
    const row = rows[rIdx];
    const rowCenterY = row.centerY;

    ctx.save();
    ctx.font = row.fontString;
    applyCanvasSpacing(ctx, row.letterSpacing ?? style.letterSpacing, style.wordSpacing);

    const rowColor = row.accentTint ? highlightColor : baseColor;
    const totalW = ctx.measureText(row.lineText).width;
    const spaceWidth = ctx.measureText(" ").width;
    const extraTokenGap =
      effectiveMode === "chip" || effectiveMode === "paper-tag" ? 14 * unitScale : 0;

    const tokenMetrics = [];
    let runningX = 0;
    for (let tIdx = 0; tIdx < row.tokens.length; tIdx += 1) {
      const tok = row.tokens[tIdx];
      const w = ctx.measureText(tok.text).width;
      tokenMetrics.push({ ...tok, width: w, localX: runningX });
      runningX += w + spaceWidth + extraTokenGap;
    }
    const measuredRowWidth = Math.max(0, runningX - spaceWidth - extraTokenGap);

    const hasCustomPerTokenBoxes =
      effectiveMode === "chip" ||
      effectiveMode === "paper-tag" ||
      effectiveMode === "active-box" ||
      effectiveMode === "spotlight" ||
      effectiveMode === "underline" ||
      effectiveMode === "karaoke-fill" ||
      row.isScatter ||
      animState.activeWordPopScale > 1.005 ||
      animState.progressiveReveal ||
      (highlightActiveWord &&
        activeWordIndex >= 0 &&
        row.tokens.some((t) => t.wordIndex === activeWordIndex));

    const activeRowWidth = hasCustomPerTokenBoxes ? measuredRowWidth : totalW;

    let rowCenterX;
    if (textAlign === "left") {
      const blockLeft = clamp(
        (anchorX ?? canvasWidth / 2) - maxLineWidth / 2,
        safeMarginX,
        canvasWidth - safeMarginX - activeRowWidth
      );
      rowCenterX = blockLeft + activeRowWidth / 2 + (row.offsetX || 0);
    } else if (textAlign === "right") {
      const blockRight = clamp(
        (anchorX ?? canvasWidth / 2) + maxLineWidth / 2,
        safeMarginX + activeRowWidth,
        canvasWidth - safeMarginX
      );
      rowCenterX = blockRight - activeRowWidth / 2 + (row.offsetX || 0);
    } else {
      rowCenterX = clamp(
        (anchorX ?? canvasWidth / 2) + (row.offsetX || 0),
        safeMarginX + activeRowWidth / 2,
        canvasWidth - safeMarginX - activeRowWidth / 2
      );
    }

    if (row.rowRotation) {
      ctx.translate(rowCenterX, rowCenterY);
      ctx.rotate(row.rowRotation);
      ctx.translate(-rowCenterX, -rowCenterY);
    }

    // Subtle baseline marker swipe before text if preset uses 'marker'
    if (fx?.underlineStyle === "marker") {
      drawUnderlineDecoration(
        ctx,
        "marker",
        activeUnderlineColor,
        rowCenterX - activeRowWidth / 2,
        rowCenterX + activeRowWidth / 2,
        rowCenterY + row.fontSize * 0.36,
        unitScale
      );
    }

    const rowStartX = rowCenterX - activeRowWidth / 2;

    if (!hasCustomPerTokenBoxes && !gradientColors) {
      const passShadowDepth = Math.max(
        0,
        Number(style.shadowDepth ?? Math.round(row.fontSize * 0.06))
      );
      const passShadowBlur = Math.max(0, Number(style.shadowBlur ?? 4));

      if (safeGlowColor && glowBlur > 0) {
        ctx.save();
        ctx.shadowColor = safeGlowColor;
        ctx.shadowBlur = glowBlur * unitScale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.textAlign = "center";
        ctx.fillStyle = rowColor;
        ctx.fillText(row.lineText, rowCenterX, rowCenterY);
        ctx.restore();
      }

      if (extrudeDepth > 0) {
        ctx.textAlign = "center";
        ctx.fillStyle = safeExtrudeColor;
        ctx.strokeStyle = safeExtrudeColor;
        const steps = Math.round(extrudeDepth);
        for (let s = steps; s >= 1; s -= 1) {
          const d = s * 1.35 * unitScale;
          if (strokeWidth > 0) {
            ctx.lineWidth = strokeWidth;
            ctx.strokeText(row.lineText, rowCenterX + d * 0.5, rowCenterY + d);
          }
          ctx.fillText(row.lineText, rowCenterX + d * 0.5, rowCenterY + d);
        }
      }

      if (style.shadow && (containerMode === "none" || passShadowBlur > 0 || passShadowDepth > 0)) {
        ctx.shadowColor = shadowRgba;
        ctx.shadowBlur = passShadowBlur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = passShadowDepth;
      }

      if (strokeWidth > 0) {
        ctx.textAlign = "center";
        ctx.strokeStyle = safeStrokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.strokeText(row.lineText, rowCenterX, rowCenterY);
      }

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      if (!hollowFill) {
        ctx.textAlign = "center";
        ctx.fillStyle = rowColor;
        ctx.fillText(row.lineText, rowCenterX, rowCenterY);
      }
    } else {
      // Token-by-token rendering supporting active boxes, paper tags, chips, spotlight, scatter, gradient, 3D
      const resolvedPillColor = sanitizeChromaSafeColor(
        fx?.highlightBgColor || highlightColor,
        highlightColor
      );

      for (let tIdx = 0; tIdx < tokenMetrics.length; tIdx += 1) {
        const tm = tokenMetrics[tIdx];
        if (tm.wordIndex > maxProgIdx && effectiveMode === "color") {
          continue;
        }

        const isActive =
          highlightActiveWord &&
          activeWordIndex >= 0 &&
          tm.wordIndex === activeWordIndex;
        const isPastOrCurrentKaraoke =
          highlightWordEnabled &&
          activeWordIndex >= 0 &&
          tm.wordIndex <= activeWordIndex;

        const tokCenterX = rowStartX + tm.localX + tm.width / 2;
        const scatterY = row.isScatter
          ? row.scatterYOffsets[tIdx % row.scatterYOffsets.length]
          : 0;
        const scatterRot = row.isScatter
          ? row.scatterAngles[tIdx % row.scatterAngles.length]
          : 0;

        const tokCenterY =
          rowCenterY +
          scatterY +
          (isActive ? animState.activeWordHopY || 0 : 0);

        const popScale = isActive
          ? Math.max(
              effectiveMode === "spotlight" ? 1.07 : 1,
              animState.activeWordPopScale || 1
            )
          : 1;

        ctx.save();
        ctx.translate(tokCenterX, tokCenterY);
        if (scatterRot) ctx.rotate(scatterRot);
        if (popScale !== 1) ctx.scale(popScale, popScale);

        if (effectiveMode === "spotlight" && !isActive && activeWordIndex >= 0) {
          ctx.globalAlpha *= Number(fx?.dimInactiveAlpha ?? 0.56);
        }

        // Token backing shapes: paper-tag, chip, or active-box
        if (effectiveMode === "paper-tag") {
          const padX = 14 * unitScale;
          const padY = 8 * unitScale;
          const boxW = tm.width + padX * 2;
          const boxH = row.fontSize * 1.15 + padY;
          const tagAngle = tIdx % 2 === 0 ? -0.028 : 0.028;
          ctx.save();
          if (!scatterRot) ctx.rotate(tagAngle);
          ctx.shadowColor = shadowRgba;
          ctx.shadowBlur = 8 * unitScale;
          ctx.shadowOffsetY = 4 * unitScale;
          ctx.fillStyle =
            isActive && highlightPillBg
              ? resolvedPillColor
              : sanitizeChromaSafeColor(fx.chipBgColor || "#FFFBEB", "#FFFBEB");
          drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 8 * unitScale);
          ctx.fill();
          ctx.restore();
        } else if (effectiveMode === "chip") {
          const padX = 14 * unitScale;
          const padY = 7 * unitScale;
          const boxW = tm.width + padX * 2;
          const boxH = row.fontSize * 1.16 + padY;
          ctx.save();
          ctx.fillStyle =
            isActive && highlightPillBg
              ? resolvedPillColor
              : sanitizeChromaSafeColor(fx.chipBgColor || "#111318", "#111318");
          drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, boxH / 2);
          ctx.fill();
          ctx.restore();
        } else if (effectiveMode === "active-box" && isActive && highlightPillBg) {
          const padX = 12 * unitScale;
          const padY = 7 * unitScale;
          const boxW = tm.width + padX * 2;
          const boxH = row.fontSize * 1.18 + padY;
          ctx.save();
          ctx.fillStyle = resolvedPillColor;
          drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 12 * unitScale);
          ctx.fill();
          ctx.restore();
        }

        // Determine readable token fill color
        let fillTarget = rowColor;
        const activeHasBoxBg =
          isActive &&
          highlightPillBg &&
          (effectiveMode === "active-box" ||
            effectiveMode === "chip" ||
            effectiveMode === "paper-tag");

        if (activeHasBoxBg) {
          fillTarget = getContrastingInk(resolvedPillColor);
        } else if (effectiveMode === "paper-tag") {
          fillTarget = sanitizeChromaSafeColor(fx.chipTextColor || "#111827", "#111827");
        } else if (effectiveMode === "chip") {
          fillTarget = sanitizeChromaSafeColor(fx.chipTextColor || "#FFFFFF", "#FFFFFF");
        } else if (effectiveMode === "karaoke-fill") {
          fillTarget = isPastOrCurrentKaraoke ? highlightColor : rowColor;
        } else if (isActive && highlightWordEnabled) {
          fillTarget = highlightColor;
        }

        ctx.textAlign = "center";

        if (safeGlowColor && (glowBlur > 0 || effectiveMode === "spotlight")) {
          if (effectiveMode !== "spotlight" || isActive) {
            ctx.save();
            ctx.shadowColor = safeGlowColor;
            ctx.shadowBlur = Math.max(12, glowBlur) * unitScale;
            ctx.fillStyle = fillTarget;
            ctx.fillText(tm.text, 0, 0);
            ctx.restore();
          }
        }

        if (extrudeDepth > 0) {
          ctx.fillStyle = safeExtrudeColor;
          ctx.strokeStyle = safeExtrudeColor;
          const steps = Math.round(extrudeDepth);
          for (let s = steps; s >= 1; s -= 1) {
            const d = s * 1.35 * unitScale;
            if (strokeWidth > 0) {
              ctx.lineWidth = strokeWidth;
              ctx.strokeText(tm.text, d * 0.5, d);
            }
            ctx.fillText(tm.text, d * 0.5, d);
          }
        }

        if (style.shadow) {
          ctx.shadowColor = shadowRgba;
          ctx.shadowBlur = Number(style.shadowBlur ?? 4);
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = Number(style.shadowDepth ?? 4);
        }

        if (strokeWidth > 0 && effectiveMode !== "chip" && effectiveMode !== "paper-tag" && !activeHasBoxBg) {
          ctx.strokeStyle = safeStrokeColor;
          ctx.lineWidth = strokeWidth;
          ctx.strokeText(tm.text, 0, 0);
        }

        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        if (!hollowFill) {
          if (gradientColors && !(isActive && highlightWordEnabled)) {
            const grad = ctx.createLinearGradient(-tm.width / 2, -row.fontSize / 2, tm.width / 2, row.fontSize / 2);
            const denom = Math.max(1, gradientColors.length - 1);
            gradientColors.forEach((col, gIdx) => {
              grad.addColorStop(gIdx / denom, col);
            });
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = fillTarget;
          }
          ctx.fillText(tm.text, 0, 0);
        }

        if (effectiveMode === "underline" && isActive) {
          drawUnderlineDecoration(
            ctx,
            "hand",
            activeUnderlineColor,
            -tm.width / 2,
            tm.width / 2,
            row.fontSize * 0.58,
            unitScale
          );
        }

        ctx.restore();
      }
    }

    // Whole-row hand-drawn underline / wiggle decoration
    if (
      fx?.underlineStyle &&
      fx.underlineStyle !== "none" &&
      fx.underlineStyle !== "marker" &&
      rIdx === rows.length - 1
    ) {
      drawUnderlineDecoration(
        ctx,
        fx.underlineStyle,
        activeUnderlineColor,
        rowCenterX - activeRowWidth / 2,
        rowCenterX + activeRowWidth / 2,
        rowCenterY + row.fontSize * 0.62,
        unitScale
      );
    }

    ctx.restore();
  }

  ctx.restore();
}

function glowNeedsHighlight(fx) {
  return Boolean(fx?.glowBlur > 0 && fx?.highlightAccentLine);
}

/**
 * Paint a solid chroma-key frame synced strictly to active words at currentTime,
 * rendering ONLY the user's selected captionLanguage ('telugu' | 'english' | 'both'),
 * with full support for stacked/3D/layered styles and deterministic animations.
 */
export function renderCaptionFrame(ctx, settings) {
  const {
    width,
    height,
    chromaHex = "#00FF00",
    currentTime = 0,
    captions = [],
    captionLanguage = "telugu",
    englishMode = "phonetic",
    highlightActiveWord = true,
    animationId = "none",
    animationSpeed = 1,
    animationIntensity = 1,
    fx = {},
    teluguStyle,
    englishStyle,
    containerStyle,
    isPlaying = false,
    isExporting = false,
  } = settings;

  if (!ctx || !width || !height) return;

  // Solid chroma key background — zero transparency, zero grid lines
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = chromaHex;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const syncState = resolveActiveWordSync(captions, currentTime, englishMode);
  if (!syncState.caption) return;

  const animState = resolveAnimationState(
    animationId,
    syncState,
    currentTime,
    width,
    height,
    !isPlaying && !isExporting,
    animationSpeed,
    animationIntensity
  );

  if (animState.alpha <= 0.01) return;

  const showTelugu = captionLanguage === "telugu" || captionLanguage === "both";
  const showEnglish = captionLanguage === "english" || captionLanguage === "both";

  const teluguLayout = showTelugu
    ? buildStyledLayout(
        ctx,
        syncState.teluguTokens,
        teluguStyle,
        fx,
        width,
        height,
        "none",
        true,
        animState
      )
    : null;
  const englishLayout = showEnglish
    ? buildStyledLayout(
        ctx,
        syncState.englishTokens,
        englishStyle,
        fx,
        width,
        height,
        englishStyle?.textTransform || "none",
        false,
        animState
      )
    : null;

  if (!teluguLayout && !englishLayout) return;

  // Prevent vertical overlap when both scripts are enabled simultaneously
  if (teluguLayout && englishLayout) {
    const dividerGapBonus = containerStyle?.dividerEnabled ? 18 : 0;
    const minGap = Math.round(
      Math.max(12, Math.min(teluguLayout.fontSize, englishLayout.fontSize) * 0.34) +
        dividerGapBonus
    );
    const desiredEnglishCenter = Math.max(
      englishLayout.centerY,
      teluguLayout.bottomY + minGap + englishLayout.blockHeight / 2
    );
    const shift = desiredEnglishCenter - englishLayout.centerY;
    if (shift !== 0) {
      englishLayout.centerY = desiredEnglishCenter;
      englishLayout.topY += shift;
      englishLayout.bottomY += shift;
      for (const row of englishLayout.rows) {
        row.centerY += shift;
      }
    }
  }

  const activeLayouts = [teluguLayout, englishLayout].filter(Boolean);
  const groupCenterX =
    activeLayouts.reduce((sum, l) => sum + (l.anchorX ?? width / 2), 0) / activeLayouts.length;
  const minTop = Math.min(...activeLayouts.map((l) => l.topY));
  const maxBottom = Math.max(...activeLayouts.map((l) => l.bottomY));
  const groupCenterY = (minTop + maxBottom) / 2;

  ctx.save();
  ctx.globalAlpha = clamp(animState.alpha, 0, 1);

  if (animState.blurPx >= 0.4 && "filter" in ctx) {
    ctx.filter = `blur(${animState.blurPx.toFixed(1)}px)`;
  }

  if (animState.offsetX || animState.offsetY) {
    ctx.translate(animState.offsetX, animState.offsetY);
  }
  if (animState.scale !== 1 || animState.rotation !== 0) {
    ctx.translate(groupCenterX, groupCenterY);
    if (animState.rotation) ctx.rotate(animState.rotation);
    if (animState.scale !== 1) ctx.scale(animState.scale, animState.scale);
    ctx.translate(-groupCenterX, -groupCenterY);
  }

  const mode = containerStyle?.mode || "none";
  if (mode === "pill" || mode === "box" || mode === "lower-third") {
    const maxTextWidth = Math.max(...activeLayouts.map((l) => l.maxLineWidth));
    const padX = Number(containerStyle?.paddingX ?? 38);
    const padY = Number(containerStyle?.paddingY ?? 22);
    const minBoxWidth = mode === "lower-third" ? width * 0.66 : 240;
    const boxW = Math.min(width * 0.92, Math.max(minBoxWidth, maxTextWidth + padX * 2));
    const boxH = maxBottom - minTop + padY * 2;
    const boxX = clamp(groupCenterX - boxW / 2, width * 0.04, width * 0.96 - boxW);
    const boxY = Math.max(24, Math.min(height - boxH - 24, minTop - padY));
    const radius =
      mode === "pill"
        ? Math.max(Number(containerStyle?.radius ?? 28), 26)
        : Number(containerStyle?.radius ?? 16);

    ctx.save();
    ctx.fillStyle = hexToRgba(
      containerStyle?.bgColor || "#111318",
      containerStyle?.bgOpacity ?? 0.95
    );
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
    ctx.fill();

    if (mode === "lower-third" || containerStyle?.accentBar) {
      ctx.fillStyle = sanitizeChromaSafeColor(
        containerStyle?.accentColor || "#F59E0B",
        "#F59E0B"
      );
      drawRoundedRect(ctx, boxX, boxY, 10, boxH, Math.min(6, radius));
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtle gold divider rule for Quote & Shayari or divider-enabled presets
  if (containerStyle?.dividerEnabled) {
    const divY =
      teluguLayout && englishLayout
        ? Math.round((teluguLayout.bottomY + englishLayout.topY) / 2)
        : Math.round(activeLayouts[0].bottomY + 14);
    const divW = Math.min(width * 0.42, 260);
    ctx.save();
    ctx.fillStyle = sanitizeChromaSafeColor(
      containerStyle?.dividerColor || "#F59E0B",
      "#F59E0B"
    );
    drawRoundedRect(ctx, groupCenterX - divW / 2, divY - 2, divW, 4, 2);
    ctx.fill();
    ctx.restore();
  }

  drawStyledBlock(
    ctx,
    teluguLayout,
    width,
    mode,
    fx,
    syncState.activeWordIndex,
    highlightActiveWord,
    animState
  );
  drawStyledBlock(
    ctx,
    englishLayout,
    width,
    mode,
    fx,
    syncState.activeEnglishWordIndex,
    highlightActiveWord,
    animState
  );

  ctx.restore();
}
