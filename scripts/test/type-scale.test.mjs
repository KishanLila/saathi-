import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ALLOWED = new Set([
  "13px",
  "16px",
  "20px",
  "32px",
  "var(--text-xs)",
  "var(--text-sm)",
  "var(--text-md)",
  "var(--text-lg)",
  "var(--text-xl)",
  "inherit",
]);

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (/\.(css|tsx|ts)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test("font sizes stay on the 13/16/20/32 scale", () => {
  const files = walk(fileURLToPath(new URL("../../src", import.meta.url)));
  const bad = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/font-size:\s*([^;]+);/g)) {
      const value = match[1].trim();
      if (!ALLOWED.has(value)) bad.push(`${file}: ${value}`);
    }
    for (const match of source.matchAll(/fontSize:\s*["']([^"']+)["']/g)) {
      if (!ALLOWED.has(match[1])) bad.push(`${file}: ${match[1]}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("UI guidelines include the five non-negotiable pastel rules", () => {
  const source = readFileSync(new URL("../../docs/UI_GUIDELINES.md", import.meta.url), "utf8");
  assert.match(source, /Non-negotiable rules/);
  assert.match(source, /8-point grid/);
  assert.match(source, /Exactly 4 font sizes/);
  assert.match(source, /Layered glass/);
  assert.match(source, /Ambient light/);
  assert.match(source, /Pastel is the default theme/);
});
