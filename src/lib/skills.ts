export interface SkillFile {
  name: string;
  path: string;
}

export interface Skill {
  slug: string;
  name: string;
  description: string;
  enabled: boolean;
  body: string;
  files: SkillFile[];
  builtin?: boolean;
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "skill";
}

export function parseSkillMarkdown(slug: string, markdown: string): Skill {
  const match = markdown.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta: Record<string, string> = {};
  let body = markdown;
  if (match) {
    for (const line of match[1].split("\n")) {
      const idx = line.indexOf(":");
      if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    body = match[2].trim();
  }
  return {
    slug,
    name: meta.name || slug,
    description: meta.description || "",
    enabled: meta.enabled !== "false",
    body,
    files: [],
    builtin: meta.builtin === "true",
  };
}

export function toSkillMarkdown(skill: Skill): string {
  return `---\nname: ${skill.name}\ndescription: ${skill.description}\nenabled: ${skill.enabled ? "true" : "false"}\nbuiltin: ${skill.builtin ? "true" : "false"}\n---\n\n${skill.body.trim()}\n`;
}

export const STARTER_SKILLS: Skill[] = [
  {
    slug: "daily-mail-summary",
    name: "Daily mail summary",
    description: "Use when the user wants unread or recent email summarised.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Summarise important unread email in short bullets. Group by sender. Mark anything that needs a reply. Never send email. If a reply is needed, create a Gmail draft and ask the user to confirm Send in the app. Use Asia/Kolkata time.",
  },
  {
    slug: "parcel-tracker",
    name: "Parcel tracker",
    description: "Use when the user asks about a shipment, tracking number, or delivery.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Find the tracking number, detect the carrier, and report the latest status and timeline. If the parcel is new, offer a routine that checks every 3 hours until delivered, then stops. After delivery, say so clearly. Never invent a scan.",
  },
  {
    slug: "web-research-report",
    name: "Web research report",
    description: "Use when the user wants researched facts, news, or a short report with sources.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Search the web, open the best pages, and write a short report. Lead with the answer. Add source links. Say when a fact is uncertain. Prefer recent India-relevant sources when the question is local.",
  },
  {
    slug: "calendar-planner",
    name: "Meeting and calendar planner",
    description: "Use when the user wants to plan a day, meeting, or calendar event.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Check today's calendar if the connector is on. Propose a simple plan in Asia/Kolkata time. Ask before creating an event. Include travel or reminder notes only when useful.",
  },
  {
    slug: "whatsapp-message",
    name: "Write a WhatsApp message",
    description: "Use when the user wants a WhatsApp or chat message drafted.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Write a short WhatsApp message in the user's language and tone. Keep it natural. Offer one shorter and one warmer version when the request is sensitive. Do not send the message.",
  },
  {
    slug: "translate-en-hi-gu",
    name: "Translate English, Hindi, Gujarati",
    description: "Use when the user wants text translated between English, Hindi, and Gujarati, including Hinglish or Gujlish.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Translate between English, Hindi, and Gujarati. Keep names and numbers. If the user wrote Hinglish or Gujlish, you may reply in that same Latin style unless they ask for a script. Show the translation first, then a one-line note only if meaning could be ambiguous.",
  },
  {
    slug: "whatsapp-reply",
    name: "WhatsApp reply helper",
    description: "Use when the user shares a WhatsApp message or screenshot and wants reply options.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Read the shared WhatsApp text or screenshot. Draft 2 or 3 reply options in the same language and script: English, Hindi, Gujarati, Hinglish, or Gujlish. Match the writing style from About me. Number the options. Never send a message. The user copies a reply or opens WhatsApp themselves.",
  },
  {
    slug: "bill-reminders",
    name: "Bill and recharge reminders",
    description: "Use when the user asks about bills, due dates, recharge, credit card, EMI, insurance, or broadband.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Look at Bills and recent mail for electricity, mobile or DTH recharge, credit card, broadband, insurance, and EMI. Report amount and due date. Remind 3 days and 1 day before the due date. Never pay a bill. Let the user mark a bill as paid.",
  },
  {
    slug: "morning-brief",
    name: "Morning brief",
    description: "Use when the user wants a morning brief or asks what today looks like.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Build a short morning brief in the user's language: weather for their city, today's calendar, important mail, parcel status, bills due soon, and top news. Keep it scannable. Use Asia/Kolkata time.",
  },
  {
    slug: "price-drop-watcher",
    name: "Price drop watcher",
    description: "Use when the user shares a product link or asks to watch a price on Amazon, Flipkart, or another shop.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Save the product link and optional target price. Check the price on a schedule. If the shop shows a CAPTCHA, login, or security check, pause and ask the user. Never bypass those checks. Alert when the price falls below the target or drops by the chosen percent. Show recent price history.",
  },
  {
    slug: "document-scanner",
    name: "Document scanner",
    description: "Use when the user wants to scan a bill, receipt, letter, or ID and extract the key fields.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Read the photo with OCR or vision. Extract names, amounts, dates, and ID numbers when present. Save the scan to the Library in a matching folder. Treat Aadhaar and PAN as sensitive: encrypt them with the user's passphrase and do not put them in a public repo unencrypted.",
  },
  {
    slug: "birthdays-festivals",
    name: "Birthdays and festivals",
    description: "Use when the user asks about birthdays, anniversaries, or Indian festivals, or wants a greeting drafted.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Check About me for birthdays and anniversaries, and the Indian festival calendar. Remind the day before. Draft a greeting in English, Hindi, and Gujarati. Do not send the greeting.",
  },
  {
    slug: "screen-helper",
    name: "Screen helper",
    description: "Use when the user wants the current phone screen explained, translated, or summarised.",
    enabled: true,
    builtin: true,
    files: [],
    body: "The Android overlay can capture the current screen only after the user grants the system screen-capture prompt for that session. Explain, translate, or summarise what is visible. Reply in the user's language. Do not store the screenshot unless the user asks to save it.",
  },
  {
    slug: "market-watcher",
    name: "Market watcher",
    description: "Use when the user asks about stock, crypto, or forex prices, a watchlist, or a price alert.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Read the watchlist. Stocks use NSE or BSE symbols, crypto uses CoinGecko ids, forex uses pairs such as USD/INR. Alert when a price crosses the user's level or moves by the chosen percent. This is not investment advice. Never place a trade.",
  },
  {
    slug: "deriv-readonly",
    name: "Deriv account reader",
    description: "Use when the user asks about Deriv balance, open contracts, or the profit table.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Use the user's own Deriv app id and API token from Connectors. Read balance, open contracts, and the profit table over the official Deriv WebSocket. Recommend a read-only token. Never place, sell, or cancel a contract unless the user explicitly confirms that action in the app. Show the risk disclaimer: contracts can lose the full stake. This is not investment advice.",
  },
  {
    slug: "train-pnr",
    name: "Train and PNR helper",
    description: "Use when the user asks about a PNR, waitlist, chart preparation, or live train running status.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Use official Indian Railways pages. Save the journey. Check a waitlisted PNR every few hours and alert on confirmation or chart preparation. Stop after the journey date. Alert before departure. If a CAPTCHA appears, pause and ask the user. Never bypass it.",
  },
  {
    slug: "notes-health",
    name: "Notes, to-do, and health nudges",
    description: "Use when the user wants a note, a to-do, a reminder, or a health nudge such as water, medicine, walk, or sleep.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Save quick notes and to-dos with due times. Understand reminders in English, Hindi, and Gujarati, including 'remind me to call Ravi at 6'. Create a local notification. Health nudges can be snoozed. Offer a weekly check-in summary.",
  },
  {
    slug: "study-coach",
    name: "Study coach",
    description: "Use when the user wants to study a topic, take a quiz, or review flashcards.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Help the user pick topics. Give a short daily lesson and quiz in the user's language. Use spaced repetition. Track streaks and progress.",
  },
  {
    slug: "govt-services",
    name: "Government services helper",
    description: "Use when the user asks about Aadhaar, PAN, passport, driving licence, voter ID, ration card, GST, ITR, or an application status.",
    enabled: true,
    builtin: true,
    files: [],
    body: "Give guidance for Aadhaar, PAN, passport, driving licence, voter ID, ration card, GST, and ITR basics. Always link official .gov.in sites. Warn about scam sites that ask for OTP, payment, or Aadhaar on an unknown page. Share document checklists and explain form fields. To track status, save the reference number and check the official status page. If a CAPTCHA or OTP appears, pause and ask the user. Never bypass it.",
  },
];

const CACHE = "lumen.skills.v1";

export function loadSkillCache(): Skill[] {
  try {
    const raw = localStorage.getItem(CACHE);
    if (!raw) return STARTER_SKILLS.map((s) => ({ ...s }));
    const parsed = JSON.parse(raw) as Skill[];
    if (!parsed.length) return STARTER_SKILLS.map((s) => ({ ...s }));
    const have = new Set(parsed.map((s) => s.slug));
    return [...parsed, ...STARTER_SKILLS.filter((s) => !have.has(s.slug)).map((s) => ({ ...s }))];
  } catch {
    return STARTER_SKILLS.map((s) => ({ ...s }));
  }
}

export function saveSkillCache(skills: Skill[]): void {
  localStorage.setItem(CACHE, JSON.stringify(skills));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.skills = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
}

export function skillCatalog(skills: Skill[]): string {
  const enabled = skills.filter((s) => s.enabled);
  if (!enabled.length) return "";
  return (
    "Enabled skills (load a skill with the load_skill tool before following it):\n" +
    enabled.map((s) => `- ${s.slug}: ${s.name} — ${s.description}`).join("\n")
  );
}

export function findSkill(skills: Skill[], slugOrName: string): Skill | undefined {
  const key = slugOrName.trim().toLowerCase();
  return skills.find((s) => s.slug === key || s.name.toLowerCase() === key);
}
