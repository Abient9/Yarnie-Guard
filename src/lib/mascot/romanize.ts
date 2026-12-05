const PHRASE_MAP: Array<[RegExp, string]> = [
  [/السلام\s*علیکم|السّلام\s*علیکم/g, "Assalam-o-Alaikum"],
  [/وعلیکم\s*السلام/g, "Walaikum Assalam"],
  [/ان\s*شاء\s*اللہ|انشاءاللہ/g, "InshaAllah"],
  [/ما\s*شاء\s*اللہ|ماشاءاللہ/g, "MashaAllah"],
  [/الحمد\s*للہ/g, "Alhamdulillah"],
  [/شکریہ/g, "shukriya"],
  [/ہاں\s*جی/g, "haan ji"],
  [/نہیں/g, "nahi"],
  [/کیسے\s*ہیں/g, "kaise hain"],
  [/آواز/g, "awaz"],
  [/اواز/g, "awaz"],
  [/آ\s*رہی\s*ہے/g, "aa rahi hai"],
  [/ارہی\s*ہے/g, "aa rahi hai"],
  [/رہی\s*ہے/g, "rahi hai"],
  [/رہا\s*ہے/g, "raha hai"],
  [/नमस्ते/g, "Namaste"],
];

const URDU_CHAR_MAP: Record<string, string> = {
  ا: "a",
  آ: "aa",
  أ: "a",
  إ: "i",
  ب: "b",
  پ: "p",
  ت: "t",
  ٹ: "t",
  ث: "s",
  ج: "j",
  چ: "ch",
  ح: "h",
  خ: "kh",
  د: "d",
  ڈ: "d",
  ذ: "z",
  ر: "r",
  ڑ: "r",
  ز: "z",
  ژ: "zh",
  س: "s",
  ش: "sh",
  ص: "s",
  ض: "z",
  ط: "t",
  ظ: "z",
  ع: "a",
  غ: "gh",
  ف: "f",
  ق: "q",
  ک: "k",
  ك: "k",
  گ: "g",
  ل: "l",
  م: "m",
  ن: "n",
  ں: "n",
  و: "o",
  ہ: "h",
  ھ: "h",
  ۃ: "t",
  ء: "",
  ی: "i",
  ي: "i",
  ے: "e",
  "؟": "?",
  "،": ",",
  "۔": ".",
};

const DEVANAGARI_CHAR_MAP: Record<string, string> = {
  अ: "a",
  आ: "aa",
  इ: "i",
  ई: "ee",
  उ: "u",
  ऊ: "oo",
  ए: "e",
  ऐ: "ai",
  ओ: "o",
  औ: "au",
  "ा": "a",
  "ि": "i",
  "ी": "ee",
  "ु": "u",
  "ू": "oo",
  "े": "e",
  "ै": "ai",
  "ो": "o",
  "ौ": "au",
  "ं": "n",
  "ँ": "n",
  "्": "",
  क: "k",
  ख: "kh",
  ग: "g",
  घ: "gh",
  च: "ch",
  छ: "chh",
  ज: "j",
  झ: "jh",
  ट: "t",
  ठ: "th",
  ड: "d",
  ढ: "dh",
  ण: "n",
  त: "t",
  थ: "th",
  द: "d",
  ध: "dh",
  न: "n",
  प: "p",
  फ: "ph",
  ब: "b",
  भ: "bh",
  म: "m",
  य: "y",
  र: "r",
  ल: "l",
  व: "v",
  श: "sh",
  ष: "sh",
  स: "s",
  ह: "h",
  "।": ".",
};

const DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;

/**
 * Transliterates Urdu/Arabic and Devanagari ASR text into readable Roman script
 * while preserving existing Latin/English words and punctuation.
 */
export function romanizeToLatin(text: string): string {
  if (!text) return "";
  let out = text.replace(DIACRITICS_RE, "");

  for (const [pattern, replacement] of PHRASE_MAP) {
    out = out.replace(pattern, replacement);
  }

  let result = "";
  for (const ch of out) {
    if (ch in URDU_CHAR_MAP) {
      result += URDU_CHAR_MAP[ch];
    } else if (ch in DEVANAGARI_CHAR_MAP) {
      result += DEVANAGARI_CHAR_MAP[ch];
    } else if (/[\u0600-\u06FF\u0900-\u0D7F]/.test(ch)) {
      // Skip any remaining Arabic/Devanagari/Indic glyphs
      continue;
    } else {
      result += ch;
    }
  }

  return result.replace(/\s{2,}/g, " ");
}
