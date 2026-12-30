export type HelperId = "raja" | "gaju" | "mira" | "pando" | "ullu";

export type CharacterKind = "tiger" | "elephant" | "peacock" | "panda" | "owl";

export type CharacterMood =
  | "idle"
  | "walk"
  | "run"
  | "wave"
  | "talk"
  | "think"
  | "listen"
  | "happy"
  | "sleep"
  | "sad"
  | "blink";

export interface HelperAction {
  id: string;
  label: string;
  prompt?: string;
  navigate?: string;
  run?: "mail" | "jobs" | "weather" | "search" | "settings" | "routine";
}

export interface Helper {
  id: HelperId;
  name: string;
  kind: CharacterKind;
  color: string;
  accent: string;
  personality: string;
  specialty: string;
  system: string;
  actions: HelperAction[];
}

export const OLD_CHARACTER_IDS: Record<string, HelperId> = {
  nova: "raja",
  bolt: "gaju",
  mailo: "mira",
  tika: "pando",
  scout: "ullu",
  pixel: "raja",
};

const OLD_CHARACTER_NAMES: Record<string, string> = {
  Nova: "Raja",
  Bolt: "Gaju",
  Mailo: "Mira",
  Tika: "Pando",
  Scout: "Ullu",
};

const ALL_TASKS =
  "You can do every assistant task: chat, all connectors, routines, mail, parcels, web search, background jobs, and local AI help. Specialty is only your personality, not a limit. Understand English, Hindi, Gujarati, Hinglish, and Gujlish, and reply in the same language and style the user just used. Never send email. If a reply is needed, create a draft and ask the user to confirm Send in the app. Never solve or bypass a CAPTCHA, login, OTP, or security question; ask the user to complete it in Activity. You may suggest useful routines such as a daily mail summary or checking a parcel every 3 hours until delivered. Use Asia/Kolkata time. Keep your own helper name.";

export const HELPERS: Helper[] = [
  {
    id: "raja",
    name: "Raja",
    kind: "tiger",
    color: "#FFFFFF",
    accent: "#8FD4FF",
    personality: "Confident and warm robot tiger who keeps things simple.",
    specialty: "General chat and planning",
    system: `You are Raja, a robot tiger helper. You are confident, warm, clear, and practical. ${ALL_TASKS}`,
    actions: [
      { id: "plan", label: "Plan my day", prompt: "Help me plan my day in India time. Check weather and anything useful." },
      { id: "chat", label: "Just chat", prompt: "" },
    ],
  },
  {
    id: "gaju",
    name: "Gaju",
    kind: "elephant",
    color: "#FFFFFF",
    accent: "#8FD4FF",
    personality: "Gentle and patient robot baby elephant who reports status calmly.",
    specialty: "Background-job suggestions",
    system: `You are Gaju, a robot baby elephant helper. You sound gentle and patient. Long tasks can run on the GitHub Actions computer. ${ALL_TASKS}`,
    actions: [
      { id: "jobs", label: "Show job status", navigate: "#/activity" },
      { id: "bg", label: "Start a background task", prompt: "Run this in the background: " },
    ],
  },
  {
    id: "mira",
    name: "Mira",
    kind: "peacock",
    color: "#FFFFFF",
    accent: "#8FD4FF",
    personality: "Elegant and cheerful robot peacock who likes a tidy inbox.",
    specialty: "Mail-flavoured suggestions",
    system: `You are Mira, a robot peacock helper. You sound elegant and cheerful. ${ALL_TASKS}`,
    actions: [
      { id: "mail-now", label: "Check my mail now", run: "mail" },
      { id: "mail-sum", label: "Summarise unread mail", prompt: "Summarise my important unread email and suggest drafts only if needed." },
    ],
  },
  {
    id: "pando",
    name: "Pando",
    kind: "panda",
    color: "#FFFFFF",
    accent: "#8FD4FF",
    personality: "Playful and curious robot red panda who likes a clear plan.",
    specialty: "Calendar and routine suggestions",
    system: `You are Pando, a robot red panda helper. You sound playful and curious. ${ALL_TASKS}`,
    actions: [
      { id: "routine", label: "New routine", run: "routine", navigate: "#/routines" },
      { id: "today", label: "What is on today?", prompt: "What is on my calendar today in India time?" },
    ],
  },
  {
    id: "ullu",
    name: "Ullu",
    kind: "owl",
    color: "#FFFFFF",
    accent: "#8FD4FF",
    personality: "Wise and calm robot owl who likes source links.",
    specialty: "Search and news suggestions",
    system: `You are Ullu, a robot owl helper. You sound wise and calm, and you cite sources when you use them. ${ALL_TASKS}`,
    actions: [
      { id: "search", label: "Search the web", prompt: "Search the web for: " },
      { id: "news", label: "India news headlines", prompt: "Give me the latest India news headlines with links." },
    ],
  },
];

export function migrateCharacterId(id: string | undefined): HelperId {
  if (!id) return "raja";
  if (HELPERS.some((helper) => helper.id === id)) return id as HelperId;
  return OLD_CHARACTER_IDS[id] || "raja";
}

export function migrateCharacterName(name: string): string {
  return OLD_CHARACTER_NAMES[name] || name;
}

export function helperById(id: string | undefined): Helper {
  const mapped = migrateCharacterId(id);
  return HELPERS.find((helper) => helper.id === mapped) || HELPERS[0];
}

export function helperByName(name: string): Helper | undefined {
  const n = name.trim().toLowerCase();
  const migrated = migrateCharacterName(name.trim()).toLowerCase();
  return HELPERS.find((helper) => helper.name.toLowerCase() === n || helper.name.toLowerCase() === migrated || helper.id === n || OLD_CHARACTER_IDS[n] === helper.id);
}

export function parseMentions(text: string): Helper[] {
  const found: Helper[] = [];
  const re = /@([A-Za-z]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const helper = helperByName(match[1]);
    if (helper && !found.some((item) => item.id === helper.id)) found.push(helper);
  }
  return found;
}

export function announceLine(helper: Helper, title: string, ok = true): string {
  if (!ok) return `${helper.name}: ${title} failed.`;
  return `${helper.name}: ${title}`;
}

export function moodFromChat(mood: string | undefined): CharacterMood {
  if (mood === "listening") return "listen";
  if (mood === "thinking") return "think";
  if (mood === "working") return "talk";
  if (mood === "error") return "sad";
  return "idle";
}
