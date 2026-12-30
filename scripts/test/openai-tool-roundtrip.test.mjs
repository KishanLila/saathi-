import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !/\\.[a-z]+$/i.test(specifier)) {
      try { return await next(specifier + ".ts", context); } catch {}
    }
    return next(specifier, context);
  }
`), pathToFileURL("./"));

test("Groq follow-up sends tool calls and tool results, including a stored extra_content signature", async () => {
  const { openaiChat, openaiFollowup } = await import("../../src/providers/openai.ts");
  const requests = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(String(init.body)));
    if (requests.length === 1) {
      return new Response(JSON.stringify({
        choices: [{
          message: {
            content: null,
            tool_calls: [{
              id: "call_1",
              type: "function",
              function: { name: "load_skill", arguments: "{\"slug\":\"mail\"}" },
              extra_content: { google: { thought_signature: "sig-openai" } },
            }],
          },
        }],
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: "Skill loaded." } }] }), { status: 200 });
  };
  try {
    const settings = {
      provider: "groq",
      keys: { gemini: "", groq: "groq-key", xai: "" },
      models: { groq: "openai/gpt-oss-20b" },
      customModel: "",
    };
    const req = {
      system: "You are Saathi.",
      messages: [{ id: "u1", role: "user", content: "Load mail skill", createdAt: 1 }],
      tools: [{ name: "load_skill", description: "Load", parameters: { type: "object", properties: {} } }],
      stream: false,
    };
    const first = await openaiChat(settings, req);
    assert.equal(first.toolCalls[0].id, "call_1");
    assert.equal(first.rawToolCalls[0].extra_content.google.thought_signature, "sig-openai");
    const second = await openaiFollowup(settings, req, first.text, first.toolCalls, ["skill body"]);
    assert.equal(second.text, "Skill loaded.");
    const follow = requests[1].messages;
    const assistant = follow.find((item) => item.tool_calls);
    assert.equal(assistant.tool_calls[0].extra_content.google.thought_signature, "sig-openai");
    const tool = follow.find((item) => item.role === "tool");
    assert.equal(tool.tool_call_id, "call_1");
    assert.equal(tool.content, "skill body");
    assert.equal(second.providerMessages[0].tool_calls[0].extra_content.google.thought_signature, "sig-openai");
    assert.equal(second.providerMessages[1].role, "tool");
    assert.equal(second.providerMessages[2].content, "Skill loaded.");

    requests.length = 0;
    globalThis.fetch = async (_url, init) => {
      requests.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ choices: [{ message: { content: "You are welcome." } }] }), { status: 200 });
    };
    await openaiChat(settings, {
      ...req,
      messages: [
        req.messages[0],
        { id: "a1", role: "assistant", content: second.text, createdAt: 2, providerMessages: second.providerMessages, tools: [{ name: "load_skill", args: { slug: "mail" }, result: "skill body" }] },
        { id: "u2", role: "user", content: "Thanks", createdAt: 3 },
      ],
    });
    const replayed = requests[0].messages;
    assert.equal(replayed.find((item) => item.tool_calls)?.tool_calls[0].id, "call_1");
    assert.equal(replayed.find((item) => item.role === "tool")?.content, "skill body");
  } finally {
    globalThis.fetch = original;
  }
});
