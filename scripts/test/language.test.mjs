import test from "node:test";
import assert from "node:assert/strict";
import { detectLanguage, languageInstruction } from "../lib/language.mjs";

test("detects Hindi, Gujarati, Hinglish, Gujlish, and English", () => {
  assert.equal(detectLanguage("आज मौसम कैसा है?"), "hi");
  assert.equal(detectLanguage("આજે હવામાન કેવું છે?"), "gu");
  assert.equal(detectLanguage("aaj mausam kaisa hai"), "hinglish");
  assert.equal(detectLanguage("aaje kem cho tame"), "gujlish");
  assert.equal(detectLanguage("What is the weather today?"), "en");
});

test("language instruction asks for the same style", () => {
  assert.match(languageInstruction("hinglish"), /Hinglish|Latin/i);
});
