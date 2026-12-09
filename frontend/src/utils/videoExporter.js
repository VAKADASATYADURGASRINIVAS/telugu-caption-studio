import { ensureFontsLoaded, renderCaptionFrame } from "./canvasRenderer";
import { roundMs } from "./timeFormat";

// Web Audio API allows createMediaElementSource() only once per <audio> element.
// Cache the graph cleanly in a WeakMap so repeated playbacks & exports never fail.
const audioGraphCache = new WeakMap();

export function getOrCreateAudioGraph(audioElement) {
  if (!audioElement) {
    throw new Error("Audio element is required to initialize Web Audio routing.");
  }
  if (audioGraphCache.has(audioElement)) {
    return audioGraphCache.get(audioElement);
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Web Audio API is not supported in this browser.");
  }

  const audioCtx = new AudioCtx();
  const sourceNode = audioCtx.createMediaElementSource(audioElement);
  const monitorGain = audioCtx.createGain();
  monitorGain.gain.value = 1.0;

  const mediaStreamDest = audioCtx.createMediaStreamDestination();

  // Route audio simultaneously to speaker monitor AND MediaStream recording destination
  sourceNode.connect(monitorGain);
  monitorGain.connect(audioCtx.destination);
  sourceNode.connect(mediaStreamDest);

  const graph = {
    audioCtx,
    sourceNode,
    monitorGain,
    mediaStreamDest,
  };
  audioGraphCache.set(audioElement, graph);
  return graph;
}

export function setMonitorMuted(audioElement, muted) {
  if (!audioElement) return;
  const cached = audioGraphCache.get(audioElement);
  if (cached) {
    cached.monitorGain.gain.value = muted ? 0.0 : 1.0;
  }
}

export async function resumeAudioContextForElement(audioElement) {
  if (!audioElement) return;
  const graph = getOrCreateAudioGraph(audioElement);
  if (graph.audioCtx.state === "suspended") {
    await graph.audioCtx.resume();
  }
}

export function selectSupportedVideoMimeType() {
  if (typeof MediaRecorder === "undefined") {
    return null;
  }
  const candidates = [
    { mimeType: "video/webm;codecs=vp9,opus", ext: "webm", label: "WebM (VP9 + Opus)" },
    { mimeType: "video/webm;codecs=vp8,opus", ext: "webm", label: "WebM (VP8 + Opus)" },
    { mimeType: "video/webm", ext: "webm", label: "WebM" },
    {
      mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      ext: "mp4",
      label: "MP4 (H.264 + AAC)",
    },
    { mimeType: "video/mp4", ext: "mp4", label: "MP4" },
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return { mimeType: "", ext: "webm", label: "WebM" };
}

function seekAudioToZero(audioElement) {
  return new Promise((resolve) => {
    if (Math.abs(audioElement.currentTime) < 0.001) {
      resolve();
      return;
    }
    const onSeeked = () => {
      audioElement.removeEventListener("seeked", onSeeked);
      resolve();
    };
    audioElement.addEventListener("seeked", onSeeked, { once: true });
    audioElement.currentTime = 0;
  });
}

async function measureExportedVideoDuration(blobUrl, fallbackDuration) {
  return new Promise((resolve) => {
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    let settled = false;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      probe.removeAttribute("src");
      probe.load();
      resolve(Number.isFinite(val) && val > 0 ? roundMs(val) : roundMs(fallbackDuration));
    };

    const timer = setTimeout(() => finish(fallbackDuration), 2500);

    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0 && probe.duration !== Infinity) {
        clearTimeout(timer);
        finish(probe.duration);
      } else {
        // Chrome WebM MediaRecorder workaround: seeking to a huge timestamp resolves real duration
        probe.ontimeupdate = () => {
          probe.ontimeupdate = null;
          clearTimeout(timer);
          const resolved = probe.duration;
          probe.currentTime = 0;
          finish(resolved);
        };
        probe.currentTime = 1e101;
      }
    };

    probe.onerror = () => {
      clearTimeout(timer);
      finish(fallbackDuration);
    };

    probe.src = blobUrl;
  });
}

/**
 * Play the uploaded <audio> element from 0 to exact end while capturing
 * its Web Audio API MediaStreamDestination + live <canvas> stream into MediaRecorder.
 */
export async function exportGreenScreenVideo({
  audioElement,
  canvasElement,
  duration,
  captions,
  renderSettings,
  fps = 30,
  muteMonitor = false,
  fileNamePrefix = "vaniscreen-captions",
  onProgress,
  abortSignal,
}) {
  if (!audioElement || !canvasElement) {
    throw new Error("Audio element and preview canvas must be ready before exporting.");
  }
  if (typeof MediaRecorder === "undefined" || typeof canvasElement.captureStream !== "function") {
    throw new Error(
      "This browser does not support canvas.captureStream + MediaRecorder video export."
    );
  }

  const exactDuration =
    Number.isFinite(audioElement.duration) && audioElement.duration > 0
      ? roundMs(audioElement.duration)
      : roundMs(duration);

  if (!exactDuration || exactDuration <= 0) {
    throw new Error("Cannot export without a valid audio duration.");
  }

  // Ensure Google Fonts (primary & preset secondary) are loaded before starting capture
  await ensureFontsLoaded(
    renderSettings.teluguStyle,
    renderSettings.englishStyle,
    renderSettings.captionLanguage,
    renderSettings.fx
  );

  const graph = getOrCreateAudioGraph(audioElement);
  if (graph.audioCtx.state === "suspended") {
    await graph.audioCtx.resume();
  }

  const previousGain = graph.monitorGain.gain.value;
  if (muteMonitor) {
    graph.monitorGain.gain.value = 0.0;
  }

  const ctx = canvasElement.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Failed to acquire 2D context for chroma-key canvas.");
  }

  // Reset playback cleanly to 0.000s before recording begins
  audioElement.pause();
  await seekAudioToZero(audioElement);

  const drawFrameAt = (t) => {
    renderCaptionFrame(ctx, {
      ...renderSettings,
      width: canvasElement.width,
      height: canvasElement.height,
      captions,
      currentTime: t,
      isPlaying: false,
      isExporting: true,
    });
  };

  drawFrameAt(0);

  const canvasStream = canvasElement.captureStream(fps);
  const videoTracks = canvasStream.getVideoTracks();
  const audioTracks = graph.mediaStreamDest.stream.getAudioTracks();
  if (videoTracks.length === 0) {
    throw new Error("Could not capture video track from preview canvas.");
  }

  const combinedStream = new MediaStream([...videoTracks, ...audioTracks]);
  const formatChoice = selectSupportedVideoMimeType();

  const recorderOptions = {
    videoBitsPerSecond: 8_000_000,
    audioBitsPerSecond: 192_000,
  };
  if (formatChoice?.mimeType) {
    recorderOptions.mimeType = formatChoice.mimeType;
  }

  const recorder = new MediaRecorder(combinedStream, recorderOptions);
  const chunks = [];

  recorder.ondataavailable = (evt) => {
    if (evt.data && evt.data.size > 0) {
      chunks.push(evt.data);
    }
  };

  return new Promise((resolve, reject) => {
    let rafId = null;
    let heartbeatId = null;
    let fallbackTimeoutId = null;
    let finished = false;
    let cancelled = false;

    const cleanup = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (heartbeatId !== null) clearInterval(heartbeatId);
      if (fallbackTimeoutId !== null) clearTimeout(fallbackTimeoutId);
      audioElement.removeEventListener("ended", handleAudioEnded);
      abortSignal?.removeEventListener("abort", handleAbort);
      videoTracks.forEach((track) => track.stop());
      graph.monitorGain.gain.value = previousGain;
    };

    const stopRecorderCleanly = () => {
      if (finished) return;
      finished = true;
      drawFrameAt(exactDuration);
      if (typeof onProgress === "function") {
        onProgress(99, exactDuration, exactDuration);
      }
      setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
        }
      }, 60);
    };

    const handleAudioEnded = () => {
      stopRecorderCleanly();
    };

    const handleAbort = () => {
      if (finished || cancelled) return;
      cancelled = true;
      audioElement.pause();
      if (recorder.state === "recording") {
        recorder.stop();
      }
      cleanup();
      reject(new DOMException("Export cancelled by user.", "AbortError"));
    };

    recorder.onerror = (evt) => {
      cleanup();
      reject(evt.error || new Error("MediaRecorder failed during video encoding."));
    };

    recorder.onstop = async () => {
      if (cancelled) return;
      cleanup();

      const actualMime = recorder.mimeType || formatChoice?.mimeType || "video/webm";
      const ext = actualMime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks, { type: actualMime });
      const url = URL.createObjectURL(blob);
      const measuredDuration = await measureExportedVideoDuration(url, exactDuration);

      if (typeof onProgress === "function") {
        onProgress(100, exactDuration, exactDuration);
      }

      const safePrefix = String(fileNamePrefix || "vaniscreen-captions")
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-");

      resolve({
        blob,
        url,
        mimeType: actualMime,
        extension: ext,
        codecLabel: formatChoice?.label || actualMime,
        filename: `${safePrefix}-${renderSettings.chromaId || "green"}.${ext}`,
        targetDuration: exactDuration,
        measuredDuration,
        fileSizeBytes: blob.size,
      });
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        handleAbort();
        return;
      }
      abortSignal.addEventListener("abort", handleAbort, { once: true });
    }

    audioElement.addEventListener("ended", handleAudioEnded, { once: true });

    const tickRender = () => {
      if (finished || cancelled) return;
      const t = Math.min(exactDuration, Math.max(0, audioElement.currentTime));
      drawFrameAt(t);
      if (typeof onProgress === "function") {
        const pct = Math.min(98, Math.round((t / exactDuration) * 100));
        onProgress(pct, t, exactDuration);
      }
      if (!audioElement.ended && t < exactDuration) {
        rafId = requestAnimationFrame(tickRender);
      }
    };

    // Guard fallback in case browser misses 'ended' event right at EOF
    fallbackTimeoutId = setTimeout(() => {
      if (!finished && !cancelled) {
        audioElement.pause();
        stopRecorderCleanly();
      }
    }, Math.round(exactDuration * 1000) + 600);

    // Secondary 33ms heartbeat keeps frame updates alive if tab loses focus briefly
    heartbeatId = setInterval(() => {
      if (!finished && !cancelled && !audioElement.paused) {
        const t = Math.min(exactDuration, Math.max(0, audioElement.currentTime));
        drawFrameAt(t);
        if (audioElement.ended || t >= exactDuration - 0.005) {
          stopRecorderCleanly();
        }
      }
    }, 33);

    recorder.start(250);
    rafId = requestAnimationFrame(tickRender);

    audioElement.play().catch((playErr) => {
      cleanup();
      if (recorder.state === "recording") {
        recorder.stop();
      }
      reject(playErr);
    });
  });
}
