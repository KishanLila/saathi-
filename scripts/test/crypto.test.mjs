import test from "node:test";
import assert from "node:assert/strict";
import { decryptJson, encryptJson } from "../lib/crypto.mjs";

test("encrypt and decrypt results round trip", () => {
  const blob = encryptJson({ items: [{ title: "hello" }] }, "test-pass");
  assert.equal(blob.encrypted, true);
  const plain = decryptJson(blob, "test-pass");
  assert.equal(plain.items[0].title, "hello");
});
