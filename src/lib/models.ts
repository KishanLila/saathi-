export const GEMINI_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (free, fast, Hindi/Gujarati)" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (free tier)" },
  { id: "gemini-helium", label: "Gemini Helium (free tier)" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash (free tier)" },
  { id: "gemini-4-neon", label: "Gemini Neon (paid)" },
  { id: "gemini-4-carbon", label: "Gemini Carbon (paid)" },
];

export const GROQ_MODELS = [
  { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B (free)" },
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (free)" },
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B (free, vision, better Hindi/Gujarati)" },
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (paid / enterprise)" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (paid / enterprise)" },
];

export const XAI_MODELS = [
  { id: "grok-4.7", label: "Cloud model 4.7 (paid, vision)" },
  { id: "grok-4.6", label: "Cloud model 4.6 (paid, vision)" },
  { id: "grok-4.5", label: "Cloud model 4.5 (paid, vision)" },
];

export const WEBLLM_MODELS = [
  { id: "SmolLM2-360M-Instruct-q4f16_1-MLC", label: "SmolLM2 360M", size: "about 200 MB", vram: "376 MB" },
  { id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC", label: "Qwen2.5 0.5B · better Hindi/Gujarati", size: "about 400 MB", vram: "945 MB" },
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", label: "Qwen2.5 1.5B · best local Hindi/Gujarati", size: "about 1.0 GB", vram: "1.6 GB" },
  { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", label: "Llama 3.2 1B · mostly English", size: "about 700 MB", vram: "879 MB" },
  { id: "Phi-3.5-mini-instruct-q4f16_1-MLC", label: "Phi-3.5 mini · mostly English", size: "about 2.2 GB", vram: "3.6 GB" },
];

export const WASM_MODELS = [
  { id: "HuggingFaceTB/SmolLM2-135M-Instruct", label: "SmolLM2 135M (CPU) · mostly English", size: "about 130 MB" },
  { id: "HuggingFaceTB/SmolLM2-360M-Instruct", label: "SmolLM2 360M (CPU) · mostly English", size: "about 250 MB" },
];

export function modelSupportsVision(provider: string, model: string): boolean {
  if (provider === "gemini" || provider === "xai" || provider === "demo") return true;
  if (provider === "groq") return model.includes("qwen");
  return false;
}
