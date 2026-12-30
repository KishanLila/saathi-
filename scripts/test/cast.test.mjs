import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const SHARED = ["idle", "blink", "happy", "talk", "listen", "think", "sad", "sleep"];

test("the roaming cast is exactly five named characters", () => {
  const source = readFileSync(new URL("../../src/mascots/cast.ts", import.meta.url), "utf8");
  const ids = [...source.matchAll(/id: "(raja|gaju|mira|pando|ullu)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, ["raja", "gaju", "mira", "pando", "ullu"]);
  assert.match(source, /kind: "tiger"/);
  assert.match(source, /kind: "elephant"/);
  assert.match(source, /kind: "peacock"/);
  assert.match(source, /kind: "panda"/);
  assert.match(source, /kind: "owl"/);
  assert.equal(source.includes("pixel"), true);
});

test("every character defines every shared expression state", () => {
  const source = readFileSync(new URL("../../src/mascots/expressions.ts", import.meta.url), "utf8");
  for (const id of ["raja", "gaju", "mira", "pando", "ullu"]) {
    const block = source.split(`${id}: [`)[1]?.split("],")[0] || "";
    for (const state of SHARED) {
      assert.match(block, new RegExp(`shared: "${state}"`), `${id} missing ${state}`);
    }
  }
});

test("old 3D character models are gone", () => {
  for (const file of ["nova.glb", "bolt.glb", "mailo.glb", "tika.glb", "scout.glb"]) {
    assert.equal(existsSync(new URL(`../../public/models/${file}`, import.meta.url)), false, file);
  }
});
