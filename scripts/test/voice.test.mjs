import test from "node:test";
import assert from "node:assert/strict";

function stripForSpeech(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>#-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

test("speech strips markdown and code", () => {
  const spoken = stripForSpeech("Hello **Kishan**\n```js\nconsole.log(1)\n```\nSee [news](https://example.com)");
  assert.equal(spoken.includes("console.log"), false);
  assert.match(spoken, /Hello Kishan/);
  assert.match(spoken, /news/);
});
