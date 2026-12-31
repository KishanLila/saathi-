import type { ToolTrace } from "../types";

export type AnswerStyle = "auto" | "step" | "normal";

export interface GuideLink {
  label: string;
  url: string;
}

export interface GuideStep {
  title: string;
  instruction: string;
  tip?: string;
  warning?: string;
  link?: GuideLink;
  check?: string;
}

export interface GuideState {
  title: string;
  steps: GuideStep[];
  index: number;
  done: boolean[];
  showAll: boolean;
  source?: "ai" | "diagnostics" | "list";
}

const HOW_TO = /\b(how (do|to|can|should)|steps? (to|for)|guide me|walk me through|set ?up|setup|fix|repair|install|link|connect|apply for|make |cook |recipe|process|troubleshoot)\b|कैसे|कैसे करें|कैसे बना|કેવી રીતે|કેમ કર|કેવી રીતે બનાવ/i;
const PHONE = /\b(saathi|overlay|floating helper|permission|microphone|notification|battery|keyboard|android|phone|apk|screen helper)\b|ओवरले|अनुमति|ઓવરલે|પરવાનગી/i;
const SIMPLE = /^(hi|hello|hey|thanks|thank you|ok|okay|yes|no|namaste|नमस्ते|નમસ્તે)\b/i;

export function wantsGuide(question: string, style: AnswerStyle = "auto", force = false): boolean {
  if (force || style === "step") return true;
  if (/i'?m stuck|make it step by step|adapt the next steps/i.test(question)) return true;
  if (style === "normal") return false;
  const text = question.trim();
  if (!text || SIMPLE.test(text)) return false;
  if (text.length < 12 && !HOW_TO.test(text)) return false;
  return HOW_TO.test(text);
}

export function isPhoneQuestion(question: string): boolean {
  return PHONE.test(question);
}

export function guideInstruction(style: AnswerStyle, force: boolean, phone: boolean): string {
  if (style === "normal" && !force) return "Answer simply. Do not turn a short question into a long numbered list unless the user asks for steps.";
  const when = force || style === "step"
    ? "Reply with a step-by-step guide."
    : "If this is a how-to, fix, setup, or process question, reply with a step-by-step guide. If it is a simple question, answer normally.";
  const phoneNote = phone
    ? " This question is about Saathi or the phone. Use the diagnostics already provided. Include settings deep-links such as #/fix/overlay, #/fix/notifications, #/fix/battery, or #/fix/app when a permission is missing."
    : " Use official https links. For Indian government tasks, use only official .gov.in pages and warn about scam sites.";
  return `${when} Prefer the make_guide tool. If you cannot call tools, reply with only JSON: {"guide":{"title":"...","steps":[{"title":"...","instruction":"...","tip":"...","warning":"...","link":{"label":"...","url":"..."},"check":"..."}]}}. Use 4 to 8 short steps. Each step needs a title and an instruction. tip, warning, link, and check are optional.${phoneNote}`;
}

export function parseGuide(text: string, tools: ToolTrace[] = []): GuideState | null {
  const fromTool = tools.map((tool) => tool.name === "make_guide" ? guideFromUnknown(safeJson(tool.result) || tool.args) : null).find(Boolean);
  if (fromTool) return fromTool;
  const json = extractJson(text);
  const fromJson = json ? guideFromUnknown(json) : null;
  if (fromJson) return fromJson;
  return parseNumberedList(text);
}

export function emptyProgress(guide: GuideState): GuideState {
  return {
    ...guide,
    index: Math.max(0, Math.min(guide.index || 0, guide.steps.length - 1)),
    done: guide.steps.map((_, i) => Boolean(guide.done?.[i])),
    showAll: Boolean(guide.showAll),
  };
}

export function stepSpeech(guide: GuideState): string {
  const step = guide.steps[guide.index];
  if (!step) return guide.title;
  return [`Step ${guide.index + 1} of ${guide.steps.length}. ${step.title}.`, step.instruction, step.tip, step.warning, step.check].filter(Boolean).join(" ");
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced?.[1] || text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return safeJson(raw.slice(start, end + 1));
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function guideFromUnknown(value: unknown): GuideState | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const guide = (row.guide && typeof row.guide === "object" ? row.guide : row) as Record<string, unknown>;
  const stepsRaw = Array.isArray(guide.steps) ? guide.steps : Array.isArray(row.steps) ? row.steps : null;
  if (!stepsRaw?.length) return null;
  const steps = stepsRaw.map(normalizeStep).filter((step): step is GuideStep => Boolean(step));
  if (steps.length < 2) return null;
  return emptyProgress({
    title: String(guide.title || row.title || "Guide"),
    steps,
    index: 0,
    done: steps.map(() => false),
    showAll: false,
    source: "ai",
  });
}

function normalizeStep(value: unknown, index: number): GuideStep | null {
  if (typeof value === "string" && value.trim()) {
    return { title: `Step ${index + 1}`, instruction: value.trim() };
  }
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const instruction = String(row.instruction || row.text || row.detail || "").trim();
  const title = String(row.title || row.name || `Step ${index + 1}`).trim();
  if (!instruction && !title) return null;
  const linkRaw = row.link && typeof row.link === "object" ? row.link as Record<string, unknown> : null;
  const url = String(linkRaw?.url || row.url || row.href || "").trim();
  return {
    title: title || `Step ${index + 1}`,
    instruction: instruction || title,
    tip: optional(row.tip),
    warning: optional(row.warning),
    check: optional(row.check || row.question),
    link: url ? { label: String(linkRaw?.label || row.linkLabel || "Open"), url } : undefined,
  };
}

function optional(value: unknown): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  return text || undefined;
}

function parseNumberedList(text: string): GuideState | null {
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const steps: GuideStep[] = [];
  for (const line of lines) {
    const match = line.match(/^(?:step\s*)?(\d+)[.)\:-]\s+(.+)/i);
    if (!match) continue;
    const body = match[2].trim();
    const tip = body.match(/\b(?:tip|note):\s*(.+)$/i)?.[1];
    const warning = body.match(/\b(?:warning|caution):\s*(.+)$/i)?.[1];
    const url = body.match(/https?:\/\/\S+|#\/fix\/\w+/)?.[0];
    steps.push({
      title: body.split(/[.!?]/)[0].slice(0, 48) || `Step ${match[1]}`,
      instruction: body,
      tip,
      warning,
      link: url ? { label: "Open", url } : undefined,
    });
  }
  if (steps.length < 2) return null;
  const title = lines.find((line) => !/^\d+[.)]/.test(line) && line.length < 80) || "Guide";
  return emptyProgress({ title, steps, index: 0, done: steps.map(() => false), showAll: false, source: "list" });
}
