import type { AppSettings } from "../types";
import { migrateCharacterId } from "../mascots/cast";
import { migrateBotId } from "./bots";

const KEY = "lumen.settings.v1";

export function defaultSystem(botName = "Saathi"): string {
  return `You are ${botName}, a personal companion for the user in India. Use Asia/Kolkata time. Be clear, practical, and concise. Understand English, Hindi, Gujarati, Hinglish, and Gujlish. Reply in the same language and script the user just used. When a connector tool can answer a question about mail, calendar, files, weather, news, parcels, or the web, use it. Never send email. If a reply is needed, create a draft and ask the user to confirm in the app. Never solve or bypass a CAPTCHA, login, OTP, or security question; ask the user to complete it. Never place a Deriv trade or pay a bill. Market notes are not investment advice. Government help must use official .gov.in sites and warn about scam pages. You may suggest useful routines such as a daily mail summary or parcel checks. Sign emails and messages with the user's name when that fits. If the user says remember or forget, that fact is already saved or removed. If you learn a lasting personal fact without that command, call propose_memory and wait for the user to approve it.`;
}

export const DEFAULT_SYSTEM = defaultSystem("Saathi");

export function defaultSettings(): AppSettings {
  return {
    displayName: "Kishan",
    botName: "Saathi",
    botAvatar: "",
    provider: "gemini",
    models: {
      gemini: "gemini-3.5-flash-lite",
      groq: "openai/gpt-oss-20b",
      xai: "grok-4.7",
      local: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    },
    keys: { gemini: "", groq: "", xai: "" },
    customModel: "",
    geminiSearch: false,
    localMode: "webllm",
    localModel: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    wasmModel: "HuggingFaceTB/SmolLM2-135M-Instruct",
    ollamaUrl: "http://localhost:11434/v1",
    lmstudioUrl: "http://localhost:1234/v1",
    localEndpointModel: "",
    githubOwner: "KishanLila",
    githubRepo: "saathi-",
    githubToken: "",
    githubBranch: "main",
    resultsPassphrase: "",
    connectors: {
      weather: true,
      web: true,
      rss: true,
      github: false,
      gmail: false,
      calendar: false,
      drive: false,
      notify: true,
      parcels: true,
      markets: true,
      deriv: false,
      trains: true,
      notes: true,
      study: true,
      govt: true,
      bills: true,
      prices: true,
      whatsapp: true,
      scanner: true,
      festivals: true,
      screen: true,
      aftershipKey: "",
      seventeenTrackKey: "",
      derivAppId: "",
      derivToken: "",
      weatherPlace: "Delhi",
      rssFeeds: "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml",
      tavilyKey: "",
      jinaKey: "",
      googleClientId: "",
      ntfyTopic: "",
      telegramBotToken: "",
      telegramChatId: "",
    },
    systemPrompt: DEFAULT_SYSTEM,
    helpersEnabled: true,
    helperCount: 1,
    activeHelper: "raja",
    lite2d: true,
    characterSize: 60,
    characterRoam: true,
    characterStay: false,
    roamOthers: false,
    characterX: -1,
    characterY: -1,
    voiceLang: "en-IN",
    uiLang: "auto",
    overlayEnabled: false,
    answerStyle: "auto",
    autoSpeak: false,
    voiceName: "",
    voiceRate: 1,
    voicePitch: 1,
    cloudTtsKey: "",
    theme: "pastel",
    accent: "#e8b86d",
    accentMode: "bot",
    spellCheck: true,
    sendWithCtrlEnter: false,
    hardwareAcceleration: true,
    autoUpdate: true,
    timezone: "Asia/Kolkata",
    activeBotId: "saathi",
    permissions: {
      sendDrafts: "ask",
      backgroundBrowser: "ask",
      shellOnRunner: "ask",
      trades: "ask",
      reviewMode: "auto",
    },
    chatHistoryRecall: true,
    haptics: true,
    notificationsOn: true,
    dataSharing: false,
    appLock: false,
  };
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSettings();
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const base = defaultSettings();
    const botName = parsed.botName?.trim() || base.botName;
    const systemPrompt = parsed.systemPrompt?.includes("You are Lumen")
      ? defaultSystem(botName)
      : parsed.systemPrompt || defaultSystem(botName);
    return {
      ...base,
      ...parsed,
      botName,
      botAvatar: parsed.botAvatar || "",
      githubOwner: parsed.githubOwner?.trim() || base.githubOwner,
      githubRepo: parsed.githubRepo?.trim() || base.githubRepo,
      systemPrompt,
      models: { ...base.models, ...(parsed.models || {}) },
      keys: { ...base.keys, ...(parsed.keys || {}) },
      connectors: { ...base.connectors, ...(parsed.connectors || {}) },
      permissions: { ...base.permissions, ...(parsed.permissions || {}), trades: "ask" },
      haptics: parsed.haptics ?? base.haptics,
      answerStyle: parsed.answerStyle === "step" || parsed.answerStyle === "normal" ? parsed.answerStyle : "auto",
      notificationsOn: parsed.notificationsOn ?? base.notificationsOn,
      dataSharing: parsed.dataSharing ?? base.dataSharing,
      appLock: parsed.appLock ?? base.appLock,
      helperCount: Math.max(1, Math.min(5, parsed.helperCount ?? base.helperCount)),
      characterSize: Math.max(40, Math.min(96, parsed.characterSize ?? base.characterSize)),
      characterRoam: parsed.characterRoam ?? base.characterRoam,
      characterStay: parsed.characterStay ?? base.characterStay,
      roamOthers: parsed.roamOthers ?? base.roamOthers,
      characterX: parsed.characterX ?? base.characterX,
      characterY: parsed.characterY ?? base.characterY,
      activeHelper: migrateCharacterId(parsed.activeHelper || base.activeHelper),
      activeBotId: migrateBotId(parsed.activeBotId || base.activeBotId),
      lite2d: true,
    };
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.settings = Date.now();
  meta.characters = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
}

export function activeModel(settings: AppSettings): string {
  if (settings.customModel.trim()) return settings.customModel.trim();
  if (settings.provider === "local") {
    if (settings.localMode === "webllm") return settings.localModel;
    if (settings.localMode === "wasm") return settings.wasmModel;
    return settings.localEndpointModel || "local-model";
  }
  if (settings.provider === "demo") return "demo";
  return settings.models[settings.provider];
}
