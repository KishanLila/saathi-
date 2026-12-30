import test from "node:test";
import assert from "node:assert/strict";
import { parseSkillMarkdown, skillCatalog } from "../lib/skills.mjs";

test("parses skill front matter", () => {
  const skill = parseSkillMarkdown("demo", "---\nname: Demo\ndescription: Use for demos\nenabled: true\n---\n\nDo the demo.");
  assert.equal(skill.name, "Demo");
  assert.equal(skill.enabled, true);
  assert.match(skill.body, /Do the demo/);
});

test("catalog lists only enabled skills", () => {
  const text = skillCatalog([
    { slug: "a", name: "A", description: "one", enabled: true },
    { slug: "b", name: "B", description: "two", enabled: false },
  ]);
  assert.match(text, /a: A/);
  assert.doesNotMatch(text, /b: B/);
});
