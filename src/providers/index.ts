import type { AppSettings, ChatMessage, GmailDraft, StreamHandlers, ToolTrace } from "../types";
import { activeModel } from "../lib/settings";
import { listTools, runTool } from "../connectors/registry";
import { loadSkillCache, skillCatalog } from "../lib/skills";
import { botIdentity, chatProfilePrompt } from "../lib/profile";
import { memoryPrompt, recallPrompt } from "../lib/memory";
import { recordApiCall } from "../lib/usage";
import { collectDiagnostics, diagnosticsPrompt, phoneGuide } from "../lib/diagnostics";
import { guideInstruction, isPhoneQuestion, parseGuide, wantsGuide } from "../lib/guide";
import { demoChat } from "./demo";
import { geminiChat, geminiFollowup } from "./gemini";
import { localChat } from "./local";
import { openaiChat, openaiFollowup } from "./openai";
import type { ChatRequest, ProviderTurn } from "./types";

export interface RunChatResult {
  text: string;
  tools: ToolTrace[];
  sources?: { title: string; url: string }[];
  draft?: GmailDraft;
  providerContents?: { role: string; parts: Record<string, unknown>[] }[];
  providerToolCalls?: Record<string, unknown>[];
  providerMessages?: Record<string, unknown>[];
  guide?: import("../lib/guide").GuideState;
}

export async function runChat(opts: {
  settings: AppSettings;
  messages: ChatMessage[];
  system: string;
  handlers: StreamHandlers;
  forceGuide?: boolean;
}): Promise<RunChatResult> {
  recordApiCall(opts.settings.provider);
  const tools = listTools(opts.settings);
  const catalog = skillCatalog(loadSkillCache());
  const profile = chatProfilePrompt();
  const lastUser = [...opts.messages].reverse().find((message) => message.role === "user")?.content || "";
  const memories = memoryPrompt(lastUser, opts.settings.activeBotId || "saathi", "chat");
  const recall = recallPrompt(lastUser, opts.settings);
  const phone = isPhoneQuestion(lastUser);
  const guideWanted = wantsGuide(lastUser, opts.settings.answerStyle || "auto", Boolean(opts.forceGuide));
  const diagnostics = phone ? await collectDiagnostics() : null;
  const guideHint = guideInstruction(opts.settings.answerStyle || "auto", Boolean(opts.forceGuide), phone);
  const req: ChatRequest = {
    system: toolHint(`${botIdentity(opts.settings)}\n${opts.system}${profile ? `\n\n${profile}` : ""}${memories ? `\n\n${memories}` : ""}${recall ? `\n\n${recall}` : ""}${catalog ? `\n\n${catalog}` : ""}\n\n${guideHint}${diagnostics ? `\n\n${diagnosticsPrompt(diagnostics)}` : ""}`, tools.map((t) => t.name), opts.settings.provider === "local"),
    messages: opts.messages,
    tools: opts.settings.provider === "demo" || opts.settings.provider === "local" ? tools : tools,
    stream: true,
    handlers: opts.handlers,
  };

  let turn = await firstTurn(opts.settings, req);
  const traces: ToolTrace[] = [];
  let draft: GmailDraft | undefined;
  let hops = 0;
  while (turn.toolCalls.length && hops < 4) {
    hops += 1;
    const results: string[] = [];
    for (const call of turn.toolCalls) {
      const result = await runTool(call.name, call.args, opts.settings);
      traces.push({ name: call.name, args: call.args, result: result.text });
      if (result.draft) draft = result.draft;
      results.push(result.text);
    }
    turn = await followTurn(opts.settings, req, turn, results);
  }
  if (turn.text && traces.length) opts.handlers.onText(turn.text);
  let guide = parseGuide(turn.text || "", traces);
  if (!guide && phone && diagnostics && (guideWanted || /fix|overlay|permission|not working|crash/i.test(lastUser))) {
    guide = phoneGuide(diagnostics);
  }
  if (guide && !guideWanted && guide.source !== "diagnostics") guide = null;
  return { text: turn.text, tools: traces, sources: turn.sources, draft, guide: guide || undefined, providerContents: turn.providerContents, providerToolCalls: turn.rawToolCalls, providerMessages: turn.providerMessages };
}

function toolHint(system: string, names: string[], local: boolean): string {
  if (!names.length) return system;
  const extra = local
    ? ` If you need a tool, reply with only JSON like {"tool":"weather_now","args":{"place":"Delhi"}}. Available tools: ${names.join(", ")}.`
    : ` You can call these tools: ${names.join(", ")}. Never send email.`;
  return system + extra;
}

async function firstTurn(settings: AppSettings, req: ChatRequest): Promise<ProviderTurn> {
  const model = activeModel(settings);
  if (settings.provider === "demo") return demoChat(req);
  if (settings.provider === "gemini") return geminiChat(settings, model, req);
  if (settings.provider === "groq" || settings.provider === "xai") return openaiChat(settings, req);
  if (settings.provider === "local") {
    if (settings.localMode === "ollama" || settings.localMode === "lmstudio") return openaiChat(settings, req);
    return localChat(settings.localMode, model, req);
  }
  return demoChat(req);
}

async function followTurn(settings: AppSettings, req: ChatRequest, prev: ProviderTurn, results: string[]): Promise<ProviderTurn> {
  const model = activeModel(settings);
  if (settings.provider === "gemini") return geminiFollowup(settings, model, req, prev, results);
  if (settings.provider === "groq" || settings.provider === "xai" || (settings.provider === "local" && (settings.localMode === "ollama" || settings.localMode === "lmstudio"))) {
    return openaiFollowup(settings, req, prev.text, prev.toolCalls, results);
  }
  const guideHit = prev.toolCalls.findIndex((call) => call.name === "make_guide" || call.name === "system_diagnostics");
  if (guideHit >= 0) return { text: results[guideHit] || "", toolCalls: [] };
  const summary = prev.toolCalls.map((c, i) => `${c.name}: ${results[i]}`).join("\n\n");
  const text = `Here is what I found:\n\n${summary}`;
  return { text, toolCalls: [] };
}
