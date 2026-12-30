import type { AppSettings } from "../types";
import { helperById } from "../mascots/cast";

export type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function speechSupported(): boolean {
  return Boolean(getSpeechRecognition());
}

export function getSpeechRecognition(): (new () => SpeechRec) | null {
  const w = window as Window & { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function stripForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PITCH: Record<string, number> = {
  raja: 1.05,
  mira: 0.95,
  pando: 1.2,
  ullu: 1.1,
  gaju: 0.88,
  nova: 1.05,
  mailo: 0.95,
  tika: 1.2,
  scout: 1.1,
  bolt: 0.88,
};

export function listVoices(): SpeechSynthesisVoice[] {
  return window.speechSynthesis?.getVoices?.() || [];
}

export function pickVoice(
  voices: { name: string; lang: string }[],
  voiceLang: string,
  preferredName = "",
): { name: string; lang: string } | undefined {
  const prefix = voiceLang.slice(0, 2).toLowerCase();
  return (
    voices.find((v) => v.name === preferredName) ||
    voices.find((v) => v.lang === voiceLang) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
    (prefix === "gu" ? voices.find((v) => v.lang.toLowerCase().startsWith("hi")) : undefined) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    voices[0]
  );
}

export function hasMatchingVoice(voices: { lang: string }[], voiceLang: string): boolean {
  const prefix = voiceLang.slice(0, 2).toLowerCase();
  return voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
}

async function speakCloud(text: string, settings: AppSettings): Promise<boolean> {
  if (!settings.cloudTtsKey) return false;
  const lang = settings.voiceLang;
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(settings.cloudTtsKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: lang, ssmlGender: "NEUTRAL" },
      audioConfig: { audioEncoding: "MP3", speakingRate: settings.voiceRate || 1 },
    }),
  });
  if (!res.ok) return false;
  const json = (await res.json()) as { audioContent?: string };
  if (!json.audioContent) return false;
  const audio = new Audio(`data:audio/mp3;base64,${json.audioContent}`);
  await audio.play();
  await new Promise<void>((resolve) => {
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
  });
  return true;
}

export function speakText(text: string, settings: AppSettings, persona?: string): Promise<void> {
  const clean = stripForSpeech(text);
  if (!clean) return Promise.resolve();
  const voices = listVoices();
  const missingMatch = !hasMatchingVoice(voices, settings.voiceLang);
  if (settings.cloudTtsKey && (missingMatch || settings.voiceLang === "gu-IN")) {
    return speakCloud(clean, settings).then((ok) => {
      if (ok) return;
      return speakLocal(clean, settings, persona);
    });
  }
  return speakLocal(clean, settings, persona);
}

function speakLocal(clean: string, settings: AppSettings, persona?: string): Promise<void> {
  if (!window.speechSynthesis) return Promise.resolve();
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = settings.voiceLang;
  utter.rate = settings.voiceRate || 1;
  const helper = helperById(persona || settings.activeHelper);
  utter.pitch = (settings.voicePitch || 1) * (PITCH[helper.id] || 1);
  const chosen = pickVoice(listVoices(), settings.voiceLang, settings.voiceName);
  if (chosen) {
    const match = listVoices().find((v) => v.name === chosen.name);
    if (match) utter.voice = match;
    if (!chosen.lang.toLowerCase().startsWith(settings.voiceLang.slice(0, 2).toLowerCase())) {
      utter.lang = chosen.lang;
    }
  }
  return new Promise((resolve) => {
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

export function stopSpeaking(): void {
  window.speechSynthesis?.cancel();
}

export async function transcribeFallback(blob: Blob, settings: AppSettings): Promise<string> {
  if (settings.keys.groq) {
    const form = new FormData();
    form.append("file", blob, "speech.webm");
    form.append("model", "whisper-large-v3-turbo");
    form.append("language", settings.voiceLang.startsWith("hi") ? "hi" : settings.voiceLang.startsWith("gu") ? "gu" : "en");
    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${settings.keys.groq}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Groq Whisper failed (${res.status})`);
    const json = (await res.json()) as { text?: string };
    return json.text || "";
  }
  if (settings.keys.gemini) {
    const data = await blobToBase64(blob);
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": settings.keys.gemini },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: `Transcribe this audio. Language hint: ${settings.voiceLang}. Return only the transcript.` },
              { inlineData: { mimeType: blob.type || "audio/webm", data } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Gemini audio transcription failed (${res.status})`);
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  }
  return transcribeLocal(blob);
}

async function transcribeLocal(blob: Blob): Promise<string> {
  const transformers = await import("@huggingface/transformers");
  const pipe = await transformers.pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", { device: "wasm" });
  const url = URL.createObjectURL(blob);
  try {
    const out = (await pipe(url)) as { text?: string };
    return out.text || "";
  } finally {
    URL.revokeObjectURL(url);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function recordUntilStop(ms = 8000): Promise<Blob> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
    };
  });
  recorder.start();
  window.setTimeout(() => {
    if (recorder.state !== "inactive") recorder.stop();
  }, ms);
  return done;
}
