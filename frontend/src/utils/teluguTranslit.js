// Lightweight offline Telugu Unicode -> readable phonetic English helper
// Used in Demo/Offline mode or instant UI re-transliteration when backend is offline.

const INDEPENDENT_VOWELS = {
  "\u0C05": "a",
  "\u0C06": "aa",
  "\u0C07": "i",
  "\u0C08": "ee",
  "\u0C09": "u",
  "\u0C0A": "oo",
  "\u0C0B": "ru",
  "\u0C0E": "e",
  "\u0C0F": "e",
  "\u0C10": "ai",
  "\u0C12": "o",
  "\u0C13": "o",
  "\u0C14": "au",
};

const MATRAS = {
  "\u0C3E": "aa",
  "\u0C3F": "i",
  "\u0C40": "ee",
  "\u0C41": "u",
  "\u0C42": "oo",
  "\u0C43": "ru",
  "\u0C44": "roo",
  "\u0C46": "e",
  "\u0C47": "e",
  "\u0C48": "ai",
  "\u0C4A": "o",
  "\u0C4B": "o",
  "\u0C4C": "au",
};

const CONSONANTS = {
  "\u0C15": "k",
  "\u0C16": "kh",
  "\u0C17": "g",
  "\u0C18": "gh",
  "\u0C19": "ng",
  "\u0C1A": "ch",
  "\u0C1B": "chh",
  "\u0C1C": "j",
  "\u0C1D": "jh",
  "\u0C1E": "ny",
  "\u0C1F": "t",
  "\u0C20": "th",
  "\u0C21": "d",
  "\u0C22": "dh",
  "\u0C23": "n",
  "\u0C24": "t",
  "\u0C25": "th",
  "\u0C26": "d",
  "\u0C27": "dh",
  "\u0C28": "n",
  "\u0C2A": "p",
  "\u0C2B": "ph",
  "\u0C2C": "b",
  "\u0C2D": "bh",
  "\u0C2E": "m",
  "\u0C2F": "y",
  "\u0C30": "r",
  "\u0C31": "r",
  "\u0C32": "l",
  "\u0C33": "l",
  "\u0C35": "v",
  "\u0C36": "sh",
  "\u0C37": "sh",
  "\u0C38": "s",
  "\u0C39": "h",
};

const VIRAMA = "\u0C4D";
const ANUSVARA = "\u0C02";
const VISARGA = "\u0C03";

export function transliterateTeluguOffline(input) {
  if (!input) return "";
  const chars = Array.from(input.trim());
  let out = "";

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (CONSONANTS[ch]) {
      out += CONSONANTS[ch];
      if (next === VIRAMA) {
        i += 1;
      } else if (next && MATRAS[next]) {
        out += MATRAS[next];
        i += 1;
      } else {
        out += "a";
      }
      continue;
    }

    if (INDEPENDENT_VOWELS[ch]) {
      out += INDEPENDENT_VOWELS[ch];
      continue;
    }

    if (ch === ANUSVARA) {
      const nextCons = next ? CONSONANTS[next] : null;
      if (!next || /[\s,.;:!?]/.test(next) || (nextCons && /^[pbm]/.test(nextCons))) {
        out += "m";
      } else {
        out += "n";
      }
      continue;
    }

    if (ch === VISARGA) {
      out += "h";
      continue;
    }

    out += ch;
  }

  const cleaned = out.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
