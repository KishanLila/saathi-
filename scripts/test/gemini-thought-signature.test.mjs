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

const settings = {
  keys: { gemini: "test-key", groq: "", xai: "" },
  geminiSearch: false,
  provider: "gemini",
};

test("Gemini follow-up replays thought signatures, including parallel calls and a later streamed signature", async () => {
  const { geminiChat, geminiFollowup } = await import("../../src/providers/gemini.ts");
  const requests = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(String(init.body));
    requests.push({ url: String(url), body });
    if (requests.length === 1) {
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [
              { functionCall: { name: "load_skill", args: { slug: "mail" } }, thoughtSignature: "sig-mail" },
              { functionCall: { name: "weather_now", args: { place: "Delhi" } } },
            ],
          },
        }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "Mail and weather are ready." }] } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const req = {
      system: "You are Saathi.",
      messages: [{ id: "u1", role: "user", content: "Check mail and weather", createdAt: 1 }],
      tools: [
        { name: "load_skill", description: "Load", parameters: { type: "object", properties: {} } },
        { name: "weather_now", description: "Weather", parameters: { type: "object", properties: {} } },
      ],
      stream: false,
    };
    const first = await geminiChat(settings, "gemini-test", req);
    assert.equal(first.toolCalls.length, 2);
    assert.equal(first.rawParts[0].thoughtSignature, "sig-mail");
    const second = await geminiFollowup(settings, "gemini-test", req, first, ["skill text", "sunny"]);
    assert.equal(second.text, "Mail and weather are ready.");
    const follow = requests[1].body.contents;
    const modelTurn = follow.find((item) => item.role === "model");
    assert.equal(modelTurn.parts[0].thoughtSignature, "sig-mail");
    assert.equal(modelTurn.parts[1].functionCall.name, "weather_now");
    assert.equal(modelTurn.parts[1].thoughtSignature, undefined);
    const responseTurn = follow[follow.length - 1];
    assert.equal(responseTurn.role, "user");
    assert.equal(responseTurn.parts[0].functionResponse.name, "load_skill");
    assert.equal(responseTurn.parts[1].functionResponse.name, "weather_now");
    assert.equal(second.providerContents[0].parts[0].thoughtSignature, "sig-mail");

    const replay = {
      ...req,
      messages: [
        req.messages[0],
        { id: "a1", role: "assistant", content: second.text, createdAt: 2, providerContents: second.providerContents },
        { id: "u2", role: "user", content: "Thanks", createdAt: 3 },
      ],
    };
    requests.length = 0;
    globalThis.fetch = async (url, init) => {
      requests.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "You are welcome." }] } }] }), { status: 200 });
    };
    await geminiChat(settings, "gemini-test", replay);
    const replayed = requests[0].contents.find((item) => item.role === "model" && item.parts[0]?.thoughtSignature);
    assert.equal(replayed.parts[0].thoughtSignature, "sig-mail");
  } finally {
    globalThis.fetch = original;
  }
});

test("streamed Gemini parts keep a thought signature that arrives in a later chunk", async () => {
  const { geminiChat } = await import("../../src/providers/gemini.ts");
  const original = globalThis.fetch;
  const chunks = [
    { candidates: [{ content: { parts: [{ functionCall: { name: "load_skill", args: { slug: "mail" } } }] } }] },
    { candidates: [{ content: { parts: [{ text: "", thoughtSignature: "sig-later" }] } }] },
  ];
  globalThis.fetch = async () => {
    const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("");
    return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
  };
  try {
    const turn = await geminiChat(settings, "gemini-test", {
      system: "You are Saathi.",
      messages: [{ id: "u1", role: "user", content: "Hi", createdAt: 1 }],
      tools: [],
      stream: true,
      handlers: { onText: () => undefined },
    });
    const signed = turn.rawParts.find((part) => part.thoughtSignature === "sig-later" || part.functionCall);
    assert.ok(turn.rawParts.some((part) => part.thoughtSignature === "sig-later"));
    assert.ok(signed);
  } finally {
    globalThis.fetch = original;
  }
});
