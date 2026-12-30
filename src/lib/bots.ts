import { HELPERS, migrateCharacterId, migrateCharacterName, OLD_CHARACTER_IDS, type HelperId } from "../mascots/cast";
import type { ProviderId } from "../types";
import { uid } from "./ids";

export interface SaathiBot {
  id: string;
  name: string;
  description: string;
  characterId: HelperId;
  avatar: string;
  color: string;
  pinned: boolean;
  hidden: boolean;
  unread: boolean;
  main: boolean;
  memory: string;
  skillSlugs: string[];
  createdAt: number;
  personaPrompt: string;
  provider: ProviderId | "";
  model: string;
  voiceLang: "en-IN" | "hi-IN" | "gu-IN" | "";
  notificationsOn: boolean;
  speakByDefault: boolean;
  kind: "bot" | "group";
  memberIds: string[];
}

const KEY = "saathi.bots.v1";

export function defaultBots(mainName = "Saathi"): SaathiBot[] {
  const now = Date.now();
  const main: SaathiBot = {
    id: "saathi",
    name: mainName,
    description: "Personal companion",
    characterId: "raja",
    avatar: "",
    color: "#e8b86d",
    pinned: true,
    hidden: false,
    unread: false,
    main: true,
    memory: "",
    skillSlugs: [],
    createdAt: now,
    personaPrompt: "",
    provider: "",
    model: "",
    voiceLang: "",
    notificationsOn: true,
    speakByDefault: false,
    kind: "bot",
    memberIds: [],
  };
  const characters = HELPERS.map((helper, index) => ({
    id: helper.id,
    name: helper.name,
    description: helper.personality,
    characterId: helper.id,
    avatar: "",
    color: helper.color,
    pinned: false,
    hidden: false,
    unread: false,
    main: false,
    memory: "",
    skillSlugs: [],
    createdAt: now + index + 1,
    personaPrompt: "",
    provider: "" as const,
    model: "",
    voiceLang: "" as const,
    notificationsOn: true,
    speakByDefault: false,
    kind: "bot" as const,
    memberIds: [] as string[],
  }));
  return [main, ...characters];
}

export function loadBots(mainName = "Saathi"): SaathiBot[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const fresh = defaultBots(mainName);
      localStorage.setItem(KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = migrateBots((JSON.parse(raw) as SaathiBot[]).filter((bot) => bot.id !== "pixel"));
    if (!parsed.length) return defaultBots(mainName).map(normalizeBot);
    const have = new Set(parsed.map((bot) => bot.id));
    const missing = defaultBots(mainName).filter((bot) => !have.has(bot.id));
    return [...parsed, ...missing].map(normalizeBot);
  } catch {
    return defaultBots(mainName);
  }
}

export function saveBots(bots: SaathiBot[]): void {
  localStorage.setItem(KEY, JSON.stringify(bots));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.bots = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
  window.dispatchEvent(new Event("saathi-bots"));
}

export function migrateBotId(id: string | undefined): string {
  if (!id) return "saathi";
  return OLD_CHARACTER_IDS[id] || id;
}

export function migrateBots(bots: SaathiBot[]): SaathiBot[] {
  const next: SaathiBot[] = [];
  const seen = new Set<string>();
  for (const bot of bots) {
    const id = migrateBotId(bot.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const renamed = bot.name === "Nova" || bot.name === "Bolt" || bot.name === "Mailo" || bot.name === "Tika" || bot.name === "Scout";
    next.push({
      ...bot,
      id,
      name: renamed ? migrateCharacterName(bot.name) : bot.name,
      characterId: migrateCharacterId(bot.characterId),
      memberIds: (bot.memberIds || []).map((member) => migrateBotId(member)),
    });
  }
  return next;
}

export function botById(bots: SaathiBot[], id: string | undefined): SaathiBot {
  const mapped = migrateBotId(id);
  return bots.find((bot) => bot.id === mapped) || bots.find((bot) => bot.id === id) || bots.find((bot) => bot.main) || bots[0];
}

export function visibleBots(bots: SaathiBot[]): SaathiBot[] {
  return bots
    .filter((bot) => !bot.hidden)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.main) - Number(a.main) || a.createdAt - b.createdAt);
}

export function hiddenBots(bots: SaathiBot[]): SaathiBot[] {
  return bots.filter((bot) => bot.hidden);
}

export function createBot(name: string, characterId: HelperId = "raja"): SaathiBot {
  const helper = HELPERS.find((item) => item.id === characterId) || HELPERS[0];
  return {
    id: uid("bot"),
    name: name.trim() || "New bot",
    description: helper.personality,
    characterId: helper.id,
    avatar: "",
    color: helper.color,
    pinned: false,
    hidden: false,
    unread: false,
    main: false,
    memory: "",
    skillSlugs: [],
    createdAt: Date.now(),
    personaPrompt: "",
    provider: "",
    model: "",
    voiceLang: "",
    notificationsOn: true,
    speakByDefault: false,
    kind: "bot",
    memberIds: [],
  };
}

export function createGroup(name: string, memberIds: string[]): SaathiBot {
  const members = memberIds.slice(0, 6);
  return {
    ...createBot(name.trim() || "Group chat", "raja"),
    description: `${members.length} bots`,
    kind: "group",
    memberIds: members,
  };
}

export function normalizeBot(bot: SaathiBot): SaathiBot {
  return {
    ...bot,
    personaPrompt: bot.personaPrompt || "",
    provider: bot.provider || "",
    model: bot.model || "",
    voiceLang: bot.voiceLang || "",
    notificationsOn: bot.notificationsOn ?? true,
    speakByDefault: bot.speakByDefault ?? false,
    skillSlugs: bot.skillSlugs || [],
    kind: bot.kind === "group" ? "group" : "bot",
    memberIds: bot.memberIds || [],
    characterId: migrateCharacterId(bot.characterId),
  };
}

export function duplicateBot(bot: SaathiBot): SaathiBot {
  return normalizeBot({
    ...bot,
    id: uid("bot"),
    name: `${bot.name} copy`,
    pinned: false,
    hidden: false,
    unread: false,
    main: false,
    createdAt: Date.now(),
  });
}

export function exportBotPayload(bot: SaathiBot): string {
  return JSON.stringify({
    name: bot.name,
    description: bot.description,
    characterId: bot.characterId,
    personaPrompt: bot.personaPrompt,
    provider: bot.provider,
    model: bot.model,
    voiceLang: bot.voiceLang,
    memory: bot.memory,
    skillSlugs: bot.skillSlugs,
  }, null, 2);
}

export function patchBot(bots: SaathiBot[], id: string, partial: Partial<SaathiBot>): SaathiBot[] {
  return bots.map((bot) => (bot.id === id ? { ...bot, ...partial, main: bot.main, id: bot.id } : bot));
}
