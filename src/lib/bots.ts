import { HELPERS, type HelperId } from "../mascots/cast";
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
}

const KEY = "saathi.bots.v1";

export function defaultBots(mainName = "Saathi"): SaathiBot[] {
  const now = Date.now();
  const main: SaathiBot = {
    id: "saathi",
    name: mainName,
    description: "Personal companion",
    characterId: "nova",
    avatar: "",
    color: "#e8b86d",
    pinned: true,
    hidden: false,
    unread: false,
    main: true,
    memory: "",
    skillSlugs: [],
    createdAt: now,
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
    const parsed = JSON.parse(raw) as SaathiBot[];
    if (!parsed.length) return defaultBots(mainName);
    const have = new Set(parsed.map((bot) => bot.id));
    const missing = defaultBots(mainName).filter((bot) => !have.has(bot.id));
    return [...parsed, ...missing];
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

export function botById(bots: SaathiBot[], id: string | undefined): SaathiBot {
  return bots.find((bot) => bot.id === id) || bots.find((bot) => bot.main) || bots[0];
}

export function visibleBots(bots: SaathiBot[]): SaathiBot[] {
  return bots
    .filter((bot) => !bot.hidden)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.main) - Number(a.main) || a.createdAt - b.createdAt);
}

export function hiddenBots(bots: SaathiBot[]): SaathiBot[] {
  return bots.filter((bot) => bot.hidden);
}

export function createBot(name: string, characterId: HelperId = "nova"): SaathiBot {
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
  };
}

export function patchBot(bots: SaathiBot[], id: string, partial: Partial<SaathiBot>): SaathiBot[] {
  return bots.map((bot) => (bot.id === id ? { ...bot, ...partial, main: bot.main, id: bot.id } : bot));
}
