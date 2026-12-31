export type ProviderId = "gemini" | "groq" | "xai" | "local" | "demo";
export type LocalMode = "webllm" | "wasm" | "ollama" | "lmstudio";

export type ChatRole = "user" | "assistant" | "system" | "tool";

export interface ImagePart {
  mimeType: string;
  dataUrl: string;
  name?: string;
}

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  images?: ImagePart[];
  attachments?: { name: string; mimeType: string; libraryId?: string }[];
  tools?: ToolTrace[];
  sources?: { title: string; url: string }[];
  pendingDraft?: GmailDraft;
  error?: boolean;
  persona?: string;
  replyTo?: string;
  reactions?: string[];
  pageId?: string;
  errorDetail?: string;
  providerContents?: { role: string; parts: Record<string, unknown>[] }[];
  providerToolCalls?: Record<string, unknown>[];
  providerMessages?: Record<string, unknown>[];
  guide?: import("./lib/guide").GuideState;
}

export interface GmailDraft {
  draftId?: string;
  to: string;
  subject: string;
  body: string;
  threadId?: string;
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  botId?: string;
  dontRemember?: boolean;
  pinned?: boolean;
  archived?: boolean;
  folder?: string;
}

export type AskMode = "allow" | "ask" | "never";

export interface PermissionSettings {
  sendDrafts: "ask" | "never";
  backgroundBrowser: AskMode;
  shellOnRunner: AskMode;
  trades: "ask";
  reviewMode: "auto" | "everything";
}

export interface ConnectorSettings {
  weather: boolean;
  web: boolean;
  rss: boolean;
  github: boolean;
  gmail: boolean;
  calendar: boolean;
  drive: boolean;
  notify: boolean;
  parcels: boolean;
  markets: boolean;
  deriv: boolean;
  trains: boolean;
  notes: boolean;
  study: boolean;
  govt: boolean;
  bills: boolean;
  prices: boolean;
  whatsapp: boolean;
  scanner: boolean;
  festivals: boolean;
  screen: boolean;
  aftershipKey: string;
  seventeenTrackKey: string;
  derivAppId: string;
  derivToken: string;
  weatherPlace: string;
  rssFeeds: string;
  tavilyKey: string;
  jinaKey: string;
  googleClientId: string;
  ntfyTopic: string;
  telegramBotToken: string;
  telegramChatId: string;
}

export interface AppSettings {
  displayName: string;
  botName: string;
  botAvatar: string;
  provider: ProviderId;
  models: Record<Exclude<ProviderId, "demo">, string>;
  keys: {
    gemini: string;
    groq: string;
    xai: string;
  };
  customModel: string;
  geminiSearch: boolean;
  localMode: LocalMode;
  localModel: string;
  wasmModel: string;
  ollamaUrl: string;
  lmstudioUrl: string;
  localEndpointModel: string;
  githubOwner: string;
  githubRepo: string;
  githubToken: string;
  githubBranch: string;
  resultsPassphrase: string;
  connectors: ConnectorSettings;
  systemPrompt: string;
  helpersEnabled: boolean;
  helperCount: number;
  activeHelper: string;
  lite2d: boolean;
  characterSize: number;
  characterRoam: boolean;
  characterStay: boolean;
  roamOthers: boolean;
  characterX: number;
  characterY: number;
  voiceLang: "en-IN" | "hi-IN" | "gu-IN";
  uiLang: "auto" | "en" | "hi" | "gu";
  overlayEnabled: boolean;
  answerStyle: "auto" | "step" | "normal";
  autoSpeak: boolean;
  voiceName: string;
  voiceRate: number;
  voicePitch: number;
  cloudTtsKey: string;
  theme: "system" | "pastel" | "dark" | "light" | "amoled" | "midnight" | "sunset" | "forest";
  accent: string;
  accentMode: "bot" | "black";
  spellCheck: boolean;
  sendWithCtrlEnter: boolean;
  hardwareAcceleration: boolean;
  autoUpdate: boolean;
  timezone: string;
  activeBotId: string;
  permissions: PermissionSettings;
  chatHistoryRecall: boolean;
  haptics: boolean;
  notificationsOn: boolean;
  dataSharing: boolean;
  appLock: boolean;
}

export interface RoutineScheduleDaily {
  type: "daily";
  time: string;
}
export interface RoutineScheduleInterval {
  type: "interval";
  everyHours: number;
}
export interface RoutineScheduleWeekly {
  type: "weekly";
  weekday: number;
  time: string;
}
export type RoutineSchedule = RoutineScheduleDaily | RoutineScheduleInterval | RoutineScheduleWeekly;
export type RoutineTrigger = "schedule" | "email" | "webhook" | "github" | "page";

export interface RoutineRun {
  at: string;
  status: "running" | "ok" | "error";
  detail?: string;
}

export interface Routine {
  id: string;
  name: string;
  prompt: string;
  enabled: boolean;
  schedule: RoutineSchedule;
  provider: string;
  model: string;
  notify: boolean;
  useConnectors: boolean;
  kind?: "prompt" | "parcels" | "mail" | "bills" | "brief" | "prices" | "occasions" | "markets" | "deriv" | "trains" | "govt" | "health";
  botId?: string;
  trigger?: RoutineTrigger;
  emailFrom?: string;
  webhookKey?: string;
  githubRepo?: string;
  pageUrl?: string;
  runs?: RoutineRun[];
}

export interface RoutinesFile {
  timezone: string;
  routines: Routine[];
}

export interface JobRecord {
  id: string;
  kind: "prompt" | "agent";
  title: string;
  prompt: string;
  status: "queued" | "running" | "done" | "failed" | "needs_user";
  createdAt: string;
  updatedAt?: string;
  provider: string;
  model: string;
  result?: string;
  error?: string;
  files?: string[];
  runUrl?: string;
  log?: string[];
}

export interface JobsFile {
  jobs: JobRecord[];
}

export interface ResultItem {
  id: string;
  kind: "routine" | "mail" | "job" | "agent" | "parcel" | "challenge" | "bill" | "brief" | "price" | "occasion" | "market" | "deriv" | "train" | "govt" | "health";
  title: string;
  body: string;
  createdAt: string;
  status: "ok" | "error";
  files?: string[];
  runUrl?: string;
}

export interface ResultsFile {
  updatedAt: string | null;
  encrypted: boolean;
  items?: ResultItem[];
  v?: number;
  alg?: string;
  kdf?: string;
  iter?: number;
  salt?: string;
  iv?: string;
  data?: string;
}

export interface MailConfig {
  enabled: boolean;
  everyHours: number;
  provider: string;
  model: string;
  maxEmails: number;
  notify: boolean;
  query: string;
}

export interface StreamHandlers {
  onText: (chunk: string) => void;
  onSources?: (sources: { title: string; url: string }[]) => void;
  signal?: AbortSignal;
}

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}
