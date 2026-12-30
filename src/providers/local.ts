import type { ChatMessage } from "../types";
import type { ChatRequest, ProviderTurn } from "./types";

export interface LocalProgress {
  text: string;
  progress: number;
}

let webllmEngine: { chat: { completions: { create: (req: unknown) => Promise<AsyncIterable<{ choices: { delta?: { content?: string } }[] }>> } }; interruptGenerate?: () => Promise<void> } | null = null;
let webllmModel = "";
let wasmPipe: ((input: unknown, opts?: unknown) => Promise<{ generated_text?: unknown }[] | { generated_text?: unknown }>) | null = null;
let wasmModel = "";

export async function detectWebGpu(): Promise<{ ok: boolean; reason: string }> {
  if (!("gpu" in navigator) || !navigator.gpu) {
    return { ok: false, reason: "This browser does not support WebGPU. Use the CPU (WASM) model, or connect Ollama / LM Studio on your PC." };
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: "WebGPU is present but no GPU adapter was found. Use the CPU model or Ollama." };
    return { ok: true, reason: "WebGPU is ready." };
  } catch {
    return { ok: false, reason: "WebGPU could not start. Use the CPU model or Ollama." };
  }
}

export async function downloadWebLlm(model: string, onProgress: (p: LocalProgress) => void): Promise<void> {
  const webllm = await import("@mlc-ai/web-llm");
  onProgress({ text: "Starting download…", progress: 0 });
  webllmEngine = (await webllm.CreateMLCEngine(model, {
    initProgressCallback: (report) => onProgress({ text: report.text, progress: report.progress }),
  })) as typeof webllmEngine;
  webllmModel = model;
}

export async function downloadWasm(model: string, onProgress: (p: LocalProgress) => void): Promise<void> {
  const transformers = await import("@huggingface/transformers");
  onProgress({ text: "Downloading CPU model…", progress: 0.05 });
  wasmPipe = (await transformers.pipeline("text-generation", model, {
    device: "wasm",
    dtype: "q8",
    progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
      onProgress({ text: info.file || info.status || "Downloading…", progress: typeof info.progress === "number" ? info.progress / 100 : 0.2 });
    },
  })) as typeof wasmPipe;
  wasmModel = model;
  onProgress({ text: "CPU model ready.", progress: 1 });
}

function historyText(system: string, messages: ChatMessage[]): string {
  const lines = [system, ""];
  for (const m of messages) {
    if (m.role === "user" || m.role === "assistant") lines.push(`${m.role === "user" ? "User" : "Assistant"}: ${m.content}`);
  }
  lines.push("Assistant:");
  return lines.join("\n");
}

export async function localChat(mode: "webllm" | "wasm", model: string, req: ChatRequest): Promise<ProviderTurn> {
  if (mode === "webllm") {
    if (!webllmEngine || webllmModel !== model) await downloadWebLlm(model, () => {});
    const stream = await webllmEngine!.chat.completions.create({
      stream: true,
      messages: [{ role: "system", content: req.system }, ...req.messages.filter((m) => m.role === "user" || m.role === "assistant").map((m) => ({ role: m.role, content: m.content }))],
    });
    let text = "";
    for await (const chunk of stream) {
      const piece = chunk.choices[0]?.delta?.content || "";
      if (piece) {
        text += piece;
        req.handlers?.onText(piece);
      }
    }
    return { text: extractToolOrText(text), toolCalls: extractToolCalls(text) };
  }
  if (!wasmPipe || wasmModel !== model) await downloadWasm(model, () => {});
  const output = await wasmPipe!(historyText(req.system, req.messages), { max_new_tokens: 256, temperature: 0.7 });
  const first = Array.isArray(output) ? output[0] : output;
  const generated = first?.generated_text;
  let text = "";
  if (typeof generated === "string") text = generated.split("Assistant:").pop()?.trim() || generated;
  else if (Array.isArray(generated)) {
    const last = generated[generated.length - 1] as { content?: string };
    text = last?.content || "";
  }
  req.handlers?.onText(text);
  return { text: extractToolOrText(text), toolCalls: extractToolCalls(text) };
}

function extractToolCalls(text: string): ProviderTurn["toolCalls"] {
  const match = text.match(/\{[\s\S]*"tool"\s*:\s*"([^"]+)"[\s\S]*\}/);
  if (!match) return [];
  try {
    const json = JSON.parse(match[0]) as { tool: string; args?: Record<string, unknown> };
    return [{ id: "local1", name: json.tool, args: json.args || {} }];
  } catch {
    return [];
  }
}

function extractToolOrText(text: string): string {
  return extractToolCalls(text).length ? "" : text;
}

export function localReady(mode: "webllm" | "wasm", model: string): boolean {
  return mode === "webllm" ? Boolean(webllmEngine && webllmModel === model) : Boolean(wasmPipe && wasmModel === model);
}
