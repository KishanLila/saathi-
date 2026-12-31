import test from "node:test";
import assert from "node:assert/strict";
import { parseGuide, wantsGuide } from "../../src/lib/guide.ts";

test("auto style uses a guide for how-to questions and not for greetings", () => {
  assert.equal(wantsGuide("How to make chai", "auto"), true);
  assert.equal(wantsGuide("How to link Aadhaar with PAN", "auto"), true);
  assert.equal(wantsGuide("Hello", "auto"), false);
  assert.equal(wantsGuide("What is the capital of India?", "auto"), false);
  assert.equal(wantsGuide("What is the capital of India?", "step"), true);
  assert.equal(wantsGuide("How to make chai", "normal"), false);
});

test("parser reads JSON guides and numbered lists", () => {
  const json = parseGuide(JSON.stringify({
    guide: {
      title: "Make chai",
      steps: [
        { title: "Boil", instruction: "Boil water and milk." },
        { title: "Serve", instruction: "Strain and serve.", tip: "Serve hot." },
      ],
    },
  }));
  assert.equal(json?.title, "Make chai");
  assert.equal(json?.steps.length, 2);
  const list = parseGuide("How to reset\n1. Open Settings.\n2. Tap Apps.\n3. Choose Saathi.");
  assert.equal(list?.steps.length, 3);
  assert.equal(list?.source, "list");
});

test("make_guide tool output becomes a guide", () => {
  const guide = parseGuide("", [{
    name: "make_guide",
    args: {},
    result: JSON.stringify({ guide: { title: "PAN", steps: [{ title: "Open", instruction: "Open the official site." }, { title: "Link", instruction: "Enter PAN and Aadhaar." }] } }),
  }]);
  assert.equal(guide?.steps[1].title, "Link");
});
