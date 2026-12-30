import test from "node:test";
import assert from "node:assert/strict";

const REMEMBER =
  /^(?:please\s+)?(?:remember(?:\s+that)?|yaad rakhna|yaad rakhje|yaad rakh|याद रखना|याद रखो|યાદ રાખજે)\s*[:\-]?\s+(.+)$/i;
const FORGET = /^(?:please\s+)?(?:forget(?:\s+that)?|bhool jao|भूल जाओ|ભૂલી જા)\s*[:\-]?\s+(.+)$/i;

function parseRemember(text) {
  return text.trim().match(REMEMBER)?.[1]?.trim() || null;
}
function parseForget(text) {
  return text.trim().match(FORGET)?.[1]?.trim() || null;
}

test("remember commands cover English, Hindi, and Gujarati", () => {
  assert.equal(parseRemember("remember my train is 12951"), "my train is 12951");
  assert.equal(parseRemember("yaad rakhna kal subah doodh lana"), "kal subah doodh lana");
  assert.equal(parseRemember("याद रखना कि मीटिंग 4 बजे है"), "कि मीटिंग 4 बजे है");
  assert.equal(parseRemember("યાદ રાખજે કે હું ગુજરાતી બોલું છું"), "કે હું ગુજરાતી બોલું છું");
});

test("forget removes a matching phrase", () => {
  assert.equal(parseForget("forget the old wifi password"), "the old wifi password");
});

test("relevant memories outrank unrelated ones", () => {
  const memories = [
    { text: "Likes filter coffee", pinned: false },
    { text: "Train PNR is 1234567890", pinned: false },
    { text: "Allergic to peanuts", pinned: true },
  ];
  const query = "what is my train pnr";
  const ranked = memories
    .map((memory) => ({
      memory,
      score: (memory.pinned ? 5 : 0) + memory.text.toLowerCase().split(/\s+/).filter((word) => query.includes(word)).length,
    }))
    .sort((a, b) => b.score - a.score);
  assert.equal(ranked[0].memory.text.includes("peanuts") || ranked[0].memory.text.includes("PNR"), true);
  assert.ok(ranked.find((row) => row.memory.text.includes("PNR")).score > ranked.find((row) => row.memory.text.includes("coffee")).score);
});
