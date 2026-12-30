import test from "node:test";
import assert from "node:assert/strict";

function pickVoice(voices, voiceLang, preferredName = "") {
  const prefix = voiceLang.slice(0, 2).toLowerCase();
  return (
    voices.find((v) => v.name === preferredName) ||
    voices.find((v) => v.lang === voiceLang) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
    (prefix === "gu" ? voices.find((v) => v.lang.toLowerCase().startsWith("hi")) : undefined) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    voices[0]
  );
}

test("Gujarati speech falls back to Hindi then English", () => {
  const voices = [
    { name: "English India", lang: "en-IN" },
    { name: "Hindi India", lang: "hi-IN" },
  ];
  assert.equal(pickVoice(voices, "gu-IN").lang, "hi-IN");
  assert.equal(pickVoice([{ name: "English India", lang: "en-IN" }], "gu-IN").lang, "en-IN");
  assert.equal(pickVoice(voices, "hi-IN").lang, "hi-IN");
});
