import test from "node:test";
import assert from "node:assert/strict";

const STRINGS = {
  en: { send: "Send" },
  hi: { send: "भेजें" },
  gu: { send: "મોકલો" },
};

function resolve(uiLang, last) {
  if (uiLang === "hi" || uiLang === "gu" || uiLang === "en") return uiLang;
  if (last === "hi" || last === "hinglish") return "hi";
  if (last === "gu" || last === "gujlish") return "gu";
  return "en";
}

test("auto UI language follows the last message style", () => {
  assert.equal(STRINGS[resolve("auto", "hinglish")].send, "भेजें");
  assert.equal(STRINGS[resolve("auto", "gujlish")].send, "મોકલો");
  assert.equal(STRINGS[resolve("en", "gu")].send, "Send");
});
