export async function completePrompt({ provider, model, prompt, system }) {
  if (process.env.WORKER_MOCK_AI === "1") {
    return `Mock reply for: ${prompt.slice(0, 180)}`;
  }
  const chosen = provider || process.env.LUMEN_PROVIDER || "gemini";
  if (chosen === "groq") return groqChat(model || "openai/gpt-oss-20b", prompt, system);
  if (chosen === "xai") return xaiChat(model || "grok-4.7", prompt, system);
  return geminiChat(model || "gemini-3.5-flash-lite", prompt, system);
}

async function geminiChat(model, prompt, system) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `Gemini HTTP ${res.status}`);
  return (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("") || "(empty)";
}

async function groqChat(model, prompt, system) {
  return openaiCompat("https://api.groq.com/openai/v1/chat/completions", process.env.GROQ_API_KEY, model, prompt, system, "GROQ_API_KEY");
}

async function xaiChat(model, prompt, system) {
  return openaiCompat("https://api.x.ai/v1/chat/completions", process.env.XAI_API_KEY, model, prompt, system, "XAI_API_KEY");
}

async function openaiCompat(url, key, model, prompt, system, name) {
  if (!key) throw new Error(`${name} is not set`);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        { role: "user", content: prompt },
      ],
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || json.error || `HTTP ${res.status}`);
  return json.choices?.[0]?.message?.content || "(empty)";
}

export async function completeWithTools({ provider, model, messages, tools }) {
  if (process.env.WORKER_MOCK_AI === "1") {
    const last = messages[messages.length - 1]?.content || "";
    if (!messages.some((m) => m.role === "tool") && /write a file|create a file/i.test(last)) {
      return { text: "", toolCalls: [{ id: "m1", name: "write_file", args: { path: "note.txt", content: "hello from agent" } }] };
    }
    if (!messages.some((m) => m.role === "tool") && /fetch|page/i.test(last)) {
      return { text: "", toolCalls: [{ id: "m2", name: "web_fetch", args: { url: "https://example.com" } }] };
    }
    return { text: `Mock agent done: ${last.slice(0, 160)}`, toolCalls: [] };
  }
  const chosen = provider || "gemini";
  if (chosen === "gemini") return geminiTools(model || "gemini-3.5-flash-lite", messages, tools);
  const url = chosen === "xai" ? "https://api.x.ai/v1/chat/completions" : "https://api.groq.com/openai/v1/chat/completions";
  const key = chosen === "xai" ? process.env.XAI_API_KEY : process.env.GROQ_API_KEY;
  if (!key) throw new Error("Missing API key for tool calls");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages,
      tools: tools.map((t) => ({ type: "function", function: t })),
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
  const msg = json.choices?.[0]?.message || {};
  return {
    text: msg.content || "",
    toolCalls: (msg.tool_calls || []).map((c) => ({
      id: c.id,
      name: c.function?.name,
      args: safeParse(c.function?.arguments),
    })),
    raw: msg,
  };
}

async function geminiTools(model, messages, tools) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const contents = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    if (m.role === "tool") {
      contents.push({ role: "user", parts: [{ functionResponse: { name: m.name, response: { result: m.content } } }] });
    } else {
      contents.push({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content || "" }] });
    }
  }
  const system = messages.find((m) => m.role === "system")?.content;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      tools: [{ functionDeclarations: tools }],
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `Gemini HTTP ${res.status}`);
  const parts = json.candidates?.[0]?.content?.parts || [];
  return {
    text: parts.map((p) => p.text || "").join(""),
    toolCalls: parts.filter((p) => p.functionCall).map((p, i) => ({ id: `g${i}`, name: p.functionCall.name, args: p.functionCall.args || {} })),
  };
}

function safeParse(raw) {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}
