/**
 * Synthesizes a valid playable WAV Blob in-browser with exact target duration
 * so Demo / Offline mode uses a real <audio> element with exact audio.duration
 * and real Web Audio API stream capture during green-screen video export.
 */

function writeAscii(view, offset, str) {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function createDemoAudioWavUrl(durationSeconds = 12.0, cues = []) {
  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const totalSamples = Math.round(durationSeconds * sampleRate);
  const dataSize = totalSamples * numChannels * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // Standard PCM RIFF/WAVE header
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  // Subtle warm studio harmonic tones aligned to cue intervals
  const chordBaseFreqs = [220.0, 277.18, 329.63, 246.94];
  let offset = 44;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    let activeIdx = -1;
    let cueLocalT = 0;
    let cueLen = 1;

    for (let c = 0; c < cues.length; c += 1) {
      if (t >= cues[c].start && t <= cues[c].end) {
        activeIdx = c;
        cueLocalT = t - cues[c].start;
        cueLen = Math.max(0.2, cues[c].end - cues[c].start);
        break;
      }
    }

    let sample = 0;
    if (activeIdx >= 0) {
      const freq = chordBaseFreqs[activeIdx % chordBaseFreqs.length];
      const attack = Math.min(1, cueLocalT / 0.08);
      const release = Math.min(1, (cueLen - cueLocalT) / 0.14);
      const env = Math.max(0, Math.min(attack, release));
      // Warm gentle pad + soft fifth harmonic
      sample =
        0.11 *
        env *
        (0.72 * Math.sin(2 * Math.PI * freq * t) +
          0.28 * Math.sin(2 * Math.PI * freq * 1.5 * t));
    } else {
      // Very subtle studio room-tone warmth (practically silent)
      sample = 0.004 * Math.sin(2 * Math.PI * 110 * t);
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offset, Math.round(clamped * 32767), true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}
