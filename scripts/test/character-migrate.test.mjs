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

test("old character ids map to the new character in the same slot", async () => {
  const { migrateCharacterId, helperById } = await import("../../src/mascots/cast.ts");
  assert.equal(migrateCharacterId("nova"), "raja");
  assert.equal(migrateCharacterId("bolt"), "gaju");
  assert.equal(migrateCharacterId("mailo"), "mira");
  assert.equal(migrateCharacterId("tika"), "pando");
  assert.equal(migrateCharacterId("scout"), "ullu");
  assert.equal(helperById("nova").name, "Raja");
  assert.equal(helperById("scout").name, "Ullu");
});
