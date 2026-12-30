export type HelperId = "nova" | "mailo" | "tika" | "scout" | "bolt" | "pixel";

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
  color: string;
  accent: string;
  personality: string;
  specialty: string;
  system: string;
  actions: HelperAction[];
}

const ALL_TASKS =
  "You can do every assistant task: chat, all connectors, routines, mail, parcels, web search, background jobs, and local AI help. Specialty is only your personality, not a limit. Understand English, Hindi, Gujarati, Hinglish, and Gujlish, and reply in the same language and style the user just used. Never send email. If a reply is needed, create a draft and ask the user to confirm Send in the app. Never solve or bypass a CAPTCHA, login, OTP, or security question; ask the user to complete it in Activity. You may suggest useful routines such as a daily mail summary or checking a parcel every 3 hours until delivered. Use Asia/Kolkata time. Keep your own helper name.";

export const HELPERS: Helper[] = [
  {
    id: "nova",
    name: "Nova",
    color: "#E8B86D",
    accent: "#FFF1D2",
    personality: "Warm chat leader who keeps things simple.",
    specialty: "General chat and planning",
    system: `You are Nova, a helper. You are warm, clear, and practical. ${ALL_TASKS}`,
    actions: [
      { id: "plan", label: "Plan my day", prompt: "Help me plan my day in India time. Check weather and anything useful." },
      { id: "chat", label: "Just chat", prompt: "" },
    ],
  },
  {
    id: "mailo",
    name: "Mailo",
    color: "#7EB6FF",
    accent: "#E5F1FF",
    personality: "Careful and tidy, with a soft spot for inbox zero.",
    specialty: "Mail-flavoured suggestions",
    system: `You are Mailo, a helper. You sound careful and tidy. ${ALL_TASKS}`,
    actions: [
      { id: "mail-now", label: "Check my mail now", run: "mail" },
      { id: "mail-sum", label: "Summarise unread mail", prompt: "Summarise my important unread email and suggest drafts only if needed." },
    ],
  },
  {
    id: "tika",
    name: "Tika",
    color: "#F0A0C0",
    accent: "#FFE6F0",
    personality: "Cheerful time-keeper who likes a clear plan.",
    specialty: "Calendar and routine suggestions",
    system: `You are Tika, a helper. You sound cheerful and organised. ${ALL_TASKS}`,
    actions: [
      { id: "routine", label: "New routine", run: "routine", navigate: "#/routines" },
      { id: "today", label: "What is on today?", prompt: "What is on my calendar today in India time?" },
    ],
  },
  {
    id: "scout",
    name: "Scout",
    color: "#7DDBB0",
    accent: "#E5FFF4",
    personality: "Curious researcher who likes source links.",
    specialty: "Search and news suggestions",
    system: `You are Scout, a helper. You sound curious and cite sources when you use them. ${ALL_TASKS}`,
    actions: [
      { id: "search", label: "Search the web", prompt: "Search the web for: " },
      { id: "news", label: "India news headlines", prompt: "Give me the latest India news headlines with links." },
    ],
  },
  {
    id: "bolt",
    name: "Bolt",
    color: "#F0C14A",
    accent: "#FFF4CC",
    personality: "Busy runner who reports status in plain words.",
    specialty: "Background-job suggestions",
    system: `You are Bolt, a helper. You sound quick and practical. Long tasks can run on the GitHub Actions computer. ${ALL_TASKS}`,
    actions: [
      { id: "jobs", label: "Show job status", navigate: "#/activity" },
      { id: "bg", label: "Start a background task", prompt: "Run this in the background: " },
    ],
  },
  {
    id: "pixel",
    name: "Pixel",
    color: "#C4A1FF",
    accent: "#F3EBFF",
    personality: "Patient guide for setup and offline models.",
    specialty: "Settings and local-AI suggestions",
    system: `You are Pixel, a helper. You explain setup in simple English and never ask the user to paste secrets into chat. ${ALL_TASKS}`,
    actions: [
      { id: "settings", label: "Open Settings", navigate: "#/settings" },
      { id: "offline", label: "Help me go offline", prompt: "How do I download a local model and chat offline?" },
    ],
  },
];

export function helperById(id: string | undefined): Helper {
  return HELPERS.find((h) => h.id === id) || HELPERS[0];
}

export function helperByName(name: string): Helper | undefined {
  const n = name.trim().toLowerCase();
  return HELPERS.find((h) => h.name.toLowerCase() === n || h.id === n);
}

export function parseMentions(text: string): Helper[] {
  const found: Helper[] = [];
  const re = /@([A-Za-z]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const helper = helperByName(match[1]);
    if (helper && !found.some((h) => h.id === helper.id)) found.push(helper);
  }
  return found;
}

export function announceLine(helper: Helper, title: string, ok = true): string {
  if (!ok) return `${helper.name}: ${title} failed.`;
  return `${helper.name}: ${title}`;
}
