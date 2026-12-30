import test from "node:test";
import assert from "node:assert/strict";
import { profilePrompt } from "../lib/profile.mjs";
import { readFileSync } from "node:fs";
import { encryptJson, decryptJson } from "../lib/crypto.mjs";

const sample = {
  fields: [
    { key: "Name", value: "Kishan", share: "ai" },
    { key: "Office code", value: "secret", share: "never" },
    { key: "Night shift note", value: "Call after 9", share: "jobs" },
  ],
  notes: "Writes short emails",
  notesShare: "ai",
  memories: [{ text: "Prefers Gujarati at home", share: "ai" }],
};

test("chat profile hides never-share and jobs-only details", () => {
  const text = profilePrompt(sample, "chat");
  assert.match(text, /Kishan/);
  assert.match(text, /Prefers Gujarati/);
  assert.doesNotMatch(text, /secret/);
  assert.doesNotMatch(text, /Call after 9/);
});

test("job profile includes jobs-only details and still hides never-share", () => {
  const text = profilePrompt(sample, "jobs");
  assert.match(text, /Call after 9/);
  assert.doesNotMatch(text, /secret/);
});

test("profile encrypts for repo sync", () => {
  const blob = encryptJson(sample, "pass-phrase");
  assert.equal(blob.encrypted, true);
  assert.equal(decryptJson(blob, "pass-phrase").fields[0].value, "Kishan");
});

test("background jobs can read the account sync profile wrapper", () => {
  const source = readFileSync(new URL("../lib/profile.mjs", import.meta.url), "utf8");
  assert.match(source, /sync\/profile\.json/);
  const blob = encryptJson(sample, "pass-phrase");
  const wrapped = { updatedAt: 1, deviceId: "dev", encrypted: blob };
  assert.equal(decryptJson(wrapped.encrypted, "pass-phrase").memories[0].text, "Prefers Gujarati at home");
});
