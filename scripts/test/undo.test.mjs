import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("UI guidelines record the polish rules", () => {
  const source = readFileSync(new URL("../../docs/UI_GUIDELINES.md", import.meta.url), "utf8");
  assert.match(source, /4\/8 px spacing grid/);
  assert.match(source, /Undo snackbar/);
  assert.match(source, /44×44/);
  assert.match(source, /reduced motion/);
});

test("design tokens cover spacing, type, and elevation", () => {
  const css = readFileSync(new URL("../../src/index.css", import.meta.url), "utf8");
  for (const token of ["--space-1", "--space-2", "--text-md", "--radius-md", "--shadow-1", "--accent-ink"]) {
    assert.match(css, new RegExp(token));
  }
  assert.match(css, /focus-visible/);
  assert.match(css, /undo-snackbar/);
});
