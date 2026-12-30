import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the roaming cast is exactly five named characters", () => {
  const source = readFileSync(new URL("../../src/mascots/cast.ts", import.meta.url), "utf8");
  const ids = [...source.matchAll(/id: "(nova|bolt|mailo|tika|scout)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, ["nova", "bolt", "mailo", "tika", "scout"]);
  assert.match(source, /kind: "robot"/);
  assert.match(source, /kind: "lion"/);
  assert.match(source, /kind: "dog"/);
  assert.match(source, /kind: "cat"/);
  assert.match(source, /kind: "bird"/);
  assert.equal(source.includes("pixel"), false);
});

test("each character model is credited and present", () => {
  const credits = readFileSync(new URL("../../CREDITS.md", import.meta.url), "utf8");
  for (const file of ["nova.glb", "bolt.glb", "mailo.glb", "tika.glb", "scout.glb"]) {
    const bytes = readFileSync(new URL(`../../public/models/${file}`, import.meta.url));
    assert.ok(bytes.length > 1000, file);
    assert.equal(bytes.subarray(0, 4).toString(), "glTF");
    assert.match(credits, new RegExp(file));
  }
  assert.match(credits, /CC0 1.0/);
});
