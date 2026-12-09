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
    return Array.from(text);
  }
  return Array.from(graphemeSegmenter.segment(text), (s) => s.segment);
}

/**
 * Preload all 12 Telugu and 12 English studio Google Fonts into the browser font cache
 * so canvas rendering reflects chosen fonts immediately without system fallback.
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
 * Ensure active fonts (and their fallback Google targets) are loaded before drawing/exporting.
 */
export async function ensureFontsLoaded(
  teluguStyle,
  englishStyle,
  captionLanguage = "telugu"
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

function buildLineLayout(
  ctx,
  tokens,
  style,
  canvasWidth,
  canvasHeight,
  transform = "none",
  isTelugu = false
) {
  if (!style?.enabled || !tokens || tokens.length === 0) return null;

  const transformedTokens = tokens.map((t) => applyTextTransform(t, transform));
  const unitScale = Math.min(canvasWidth, canvasHeight) / 1080;
  const fontSize = Math.max(16, Math.round((style.fontSize || 48) * unitScale));
  const fontWeight = style.fontWeight || 600;
  const fontFamily = getFontStack(style.fontFamily, isTelugu);
  const fontString = `${fontWeight} ${fontSize}px ${fontFamily}`;

  ctx.save();
  ctx.font = fontString;
  applyCanvasSpacing(ctx, style.letterSpacing, style.wordSpacing);

  const maxWidth = canvasWidth * (canvasWidth > canvasHeight ? 0.8 : 0.86);
  const lines = wrapCanvasTokens(ctx, transformedTokens, maxWidth);
  if (lines.length === 0) {
    ctx.restore();
    return null;
  }

  const lineHeightRatio = Math.max(1.0, Math.min(1.8, Number(style.lineHeight) || 1.26));
  const lineHeight = Math.round(fontSize * lineHeightRatio);
  const blockHeight = lines.length * lineHeight;
  let maxLineWidth = 0;
  for (const lineTokens of lines) {
    const lineText = lineTokens.map((t) => t.text).join(" ");
    maxLineWidth = Math.max(maxLineWidth, ctx.measureText(lineText).width);
  }
  ctx.restore();

  const centerY = canvasHeight * ((style.yPct ?? 75) / 100);
  const topY = centerY - blockHeight / 2;

  return {
    lines,
    fontSize,
    fontString,
    lineHeight,
    blockHeight,
    maxLineWidth,
    centerY,
    topY,
    bottomY: topY + blockHeight,
    style,
  };
}

function pickActiveHighlightColor(style) {
  if (style?.highlightColor) {
    return sanitizeChromaSafeColor(style.highlightColor, "#FACC15");
  }
  const baseColor = sanitizeChromaSafeColor(style?.color, "#FFFFFF").toUpperCase();
  if (baseColor === "#FDE047" || baseColor === "#FACC15" || baseColor === "#EAB308" || baseColor === "#F59E0B") {
    return "#FFFFFF";
  }
  return "#FACC15";
}

function drawTextBlock(
  ctx,
  layout,
  canvasWidth,
  containerMode,
  activeWordIndex = -1,
  highlightActiveWord = true
) {
  if (!layout) return;
  const { lines, fontSize, fontString, lineHeight, topY, style } = layout;

  ctx.save();
  ctx.font = fontString;
  applyCanvasSpacing(ctx, style.letterSpacing, style.wordSpacing);
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  const centerX = canvasWidth / 2;
  const strokeWidth = Math.max(0, Number(style.strokeWidth) || 0);
  const baseColor = sanitizeChromaSafeColor(style.color, "#FFFFFF");
  const safeStrokeColor = sanitizeChromaSafeColor(style.strokeColor, "#0B0D10");
  const highlightColor = pickActiveHighlightColor(style);

  const shadowDepth = Math.max(
    0,
    Number(style.shadowDepth ?? Math.max(2, Math.round(fontSize * 0.06)))
  );
  const shadowBlur = Math.max(0, Number(style.shadowBlur ?? 4));

  for (let i = 0; i < lines.length; i += 1) {
    const lineY = topY + lineHeight * (i + 0.5);
    const lineTokens = lines[i];
    const lineText = lineTokens.map((t) => t.text).join(" ");
    const hasHighlightedWordOnLine =
      highlightActiveWord &&
      activeWordIndex >= 0 &&
      lineTokens.some((t) => t.wordIndex === activeWordIndex);

    if (style.shadow && (containerMode === "none" || shadowBlur > 0 || shadowDepth > 0)) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = shadowDepth;
    } else {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }

    if (strokeWidth > 0) {
      ctx.textAlign = "center";
      ctx.strokeStyle = safeStrokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(lineText, centerX, lineY);
    }

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    if (!hasHighlightedWordOnLine) {
      ctx.textAlign = "center";
      ctx.fillStyle = baseColor;
      ctx.fillText(lineText, centerX, lineY);
    } else {
      const totalWidth = ctx.measureText(lineText).width;
      const startX = centerX - totalWidth / 2;
      ctx.textAlign = "left";

      for (let tIdx = 0; tIdx < lineTokens.length; tIdx += 1) {
        const tok = lineTokens[tIdx];
        const uptoCurrent = lineTokens
          .slice(0, tIdx + 1)
          .map((item) => item.text)
          .join(" ");
        const xOffset = ctx.measureText(uptoCurrent).width - ctx.measureText(tok.text).width;
        ctx.fillStyle =
          tok.wordIndex === activeWordIndex ? highlightColor : baseColor;
        ctx.fillText(tok.text, startX + xOffset, lineY);
      }
    }
  }

  ctx.restore();
}

/**
 * Paint a solid chroma-key frame synced strictly to active words at currentTime,
 * rendering ONLY the user's selected captionLanguage ('telugu' | 'english' | 'both').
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
    teluguStyle,
    englishStyle,
    containerStyle,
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

  const showTelugu = captionLanguage === "telugu" || captionLanguage === "both";
  const showEnglish = captionLanguage === "english" || captionLanguage === "both";

  const teluguLayout = showTelugu
    ? buildLineLayout(ctx, syncState.teluguTokens, teluguStyle, width, height, "none", true)
    : null;
  const englishLayout = showEnglish
    ? buildLineLayout(
        ctx,
        syncState.englishTokens,
        englishStyle,
        width,
        height,
        englishStyle?.textTransform || "none",
        false
      )
    : null;

  if (!teluguLayout && !englishLayout) return;

  // Prevent overlap when both lines are displayed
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
    if (desiredEnglishCenter !== englishLayout.centerY) {
      englishLayout.centerY = desiredEnglishCenter;
      englishLayout.topY = desiredEnglishCenter - englishLayout.blockHeight / 2;
      englishLayout.bottomY = englishLayout.topY + englishLayout.blockHeight;
    }
  }

  const mode = containerStyle?.mode || "none";
  if (mode === "pill" || mode === "box" || mode === "lower-third") {
    const activeLayouts = [teluguLayout, englishLayout].filter(Boolean);
    const maxTextWidth = Math.max(...activeLayouts.map((l) => l.maxLineWidth));
    const minTop = Math.min(...activeLayouts.map((l) => l.topY));
    const maxBottom = Math.max(...activeLayouts.map((l) => l.bottomY));

    const padX = Number(containerStyle?.paddingX ?? 38);
    const padY = Number(containerStyle?.paddingY ?? 22);
    const minBoxWidth = mode === "lower-third" ? width * 0.66 : 240;
    const boxW = Math.min(width * 0.92, Math.max(minBoxWidth, maxTextWidth + padX * 2));
    const boxH = maxBottom - minTop + padY * 2;
    const boxX = (width - boxW) / 2;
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
    const activeLayouts = [teluguLayout, englishLayout].filter(Boolean);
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
    drawRoundedRect(ctx, (width - divW) / 2, divY - 2, divW, 4, 2);
    ctx.fill();
    ctx.restore();
  }

  drawTextBlock(
    ctx,
    teluguLayout,
    width,
    mode,
    syncState.activeWordIndex,
    highlightActiveWord
  );
  drawTextBlock(
    ctx,
    englishLayout,
    width,
    mode,
    syncState.activeEnglishWordIndex,
    highlightActiveWord
  );
}
