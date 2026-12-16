import type { AgentRequest } from "./types.js";

/**
 * The report speaks the language the person writes to their agents in. Detected from the
 * messages themselves: the writing system first (Cyrillic, CJK, Hangul…), then common words for
 * Latin-script languages. --lang overrides it.
 */
export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  ru: "Russian",
  uk: "Ukrainian",
  es: "Spanish",
  pt: "Portuguese",
  de: "German",
  fr: "French",
  it: "Italian",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
};

/** Interface labels exist for these; other languages get English labels and a story in their language. */
export const UI_LANGS = ["en", "ru"] as const;
export type UiLang = (typeof UI_LANGS)[number];

const STOPWORDS: Record<string, string[]> = {
  en: ["the", "and", "is", "to", "it", "this", "that", "with", "for", "please", "can", "you", "what", "how"],
  es: ["el", "la", "que", "de", "y", "en", "por", "para", "con", "una", "esto", "como", "puedes", "hacer"],
  pt: ["o", "que", "de", "e", "não", "uma", "para", "com", "isso", "você", "como", "fazer", "está", "por"],
  de: ["der", "die", "und", "ist", "nicht", "das", "mit", "für", "bitte", "kannst", "wie", "ich", "auf", "ein"],
  fr: ["le", "la", "et", "est", "les", "des", "pour", "avec", "pas", "que", "une", "comment", "peux", "faire"],
  it: ["il", "che", "di", "e", "non", "per", "con", "una", "questo", "come", "puoi", "fare", "sono", "della"],
};

const UKRAINIAN = /[іїєґІЇЄҐ]/;

function scriptOf(text: string): string | null {
  let cyr = 0;
  let han = 0;
  let kana = 0;
  let hangul = 0;
  let latin = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x0400 && c <= 0x04ff) cyr++;
    else if (c >= 0x3040 && c <= 0x30ff) kana++;
    else if (c >= 0x4e00 && c <= 0x9fff) han++;
    else if (c >= 0xac00 && c <= 0xd7af) hangul++;
    else if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0xc0 && c <= 0x24f)) latin++;
  }
  const max = Math.max(cyr, han, kana, hangul, latin);
  if (!max) return null;
  if (max === cyr) return UKRAINIAN.test(text) ? "uk" : "ru";
  if (max === kana || (max === han && kana > 0)) return "ja";
  if (max === han) return "zh";
  if (max === hangul) return "ko";
  return "latin";
}

function latinLanguage(text: string): string {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  let best = "en";
  let bestScore = 0;
  for (const [lang, list] of Object.entries(STOPWORDS)) {
    const set = new Set(list);
    const score = words.filter((w) => set.has(w)).length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}

/** Most frequent language among the person's messages; null if there is nothing to judge by. */
export function detectLanguage(requests: AgentRequest[]): string | null {
  const votes = new Map<string, number>();
  // Short go-aheads ("ok", "да") say little; code and paths are mostly Latin noise.
  const sample = requests.filter((r) => r.text.length >= 20).slice(-3000);
  for (const r of sample) {
    const text = r.text.replace(/```[\s\S]*?```/g, " ").replace(/`[^`]*`/g, " ").replace(/\S+[/.]\S+/g, " ");
    const script = scriptOf(text);
    if (!script) continue;
    const lang = script === "latin" ? latinLanguage(text) : script;
    votes.set(lang, (votes.get(lang) ?? 0) + 1);
  }
  const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

export function uiLang(lang: string): UiLang {
  return (UI_LANGS as readonly string[]).includes(lang) ? (lang as UiLang) : "en";
}

export function languageName(lang: string): string {
  return LANGUAGE_NAMES[lang] ?? "English";
}
