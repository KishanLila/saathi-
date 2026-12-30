export type DetectedLang = "en" | "hi" | "gu" | "hinglish" | "gujlish";
export type UiLang = "auto" | "en" | "hi" | "gu";

const HINGLISH = /\b(hai|hain|kya|nahi|nahin|mujhe|tum|aap|kaise|kaisa|kyu|kyun|accha|theek|yaar|bhai|karo|karna|mera|meri|haan)\b/i;
const GUJLISH = /\b(che|chu|cho|shu|kem|tame|tamne|maru|mari|nathi|saras|aavjo|kemcho|su)\b/i;

export function detectLanguage(text: string): DetectedLang {
  const value = String(text || "");
  if (/[\u0A80-\u0AFF]/.test(value)) return "gu";
  if (/[\u0900-\u097F]/.test(value)) return "hi";
  if (GUJLISH.test(value)) return "gujlish";
  if (HINGLISH.test(value)) return "hinglish";
  return "en";
}

export function languageInstruction(code: DetectedLang): string {
  if (code === "hi") return "Reply in Hindi using Devanagari script.";
  if (code === "gu") return "Reply in Gujarati using Gujarati script.";
  if (code === "hinglish") return "The user wrote Hinglish in Latin script. Reply in the same Hinglish style.";
  if (code === "gujlish") return "The user wrote Gujlish in Latin script. Reply in the same Gujlish style.";
  return "Reply in English.";
}

export function voiceLangFor(code: DetectedLang): "en-IN" | "hi-IN" | "gu-IN" {
  if (code === "hi" || code === "hinglish") return "hi-IN";
  if (code === "gu" || code === "gujlish") return "gu-IN";
  return "en-IN";
}
