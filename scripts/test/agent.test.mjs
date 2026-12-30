import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runAgentJob } from "../lib/agent.mjs";

test("background agent writes a file and finishes", async () => {
  process.env.WORKER_MOCK_AI = "1";
  process.env.CONNECTOR_MOCK = "1";
  const root = await mkdtemp(path.join(os.tmpdir(), "lumen-agent-"));
  const result = await runAgentJob(
    { id: "job_test", prompt: "Please write a file with a greeting", provider: "gemini", model: "demo" },
    root,
  );
  assert.match(result.text, /Mock agent done|Done|hello/i);
  const text = await readFile(path.join(root, "job_test", "note.txt"), "utf8");
  assert.equal(text, "hello from agent");
  assert.ok(result.files.includes("note.txt"));
});

test("agent pauses when a page asks for a CAPTCHA", async () => {
  process.env.WORKER_MOCK_AI = "1";
  process.env.CONNECTOR_MOCK = "1";
  const { runConnector } = await import("../lib/connectors.mjs");
  await assert.rejects(
    () => runConnector("browse_page", { url: "https://example.com/captcha" }, { workspace: os.tmpdir() }),
    /Needs you|captcha/i,
  );
});

test("gmail draft connector never reports a send", async () => {
  process.env.CONNECTOR_MOCK = "1";
  const { runConnector } = await import("../lib/connectors.mjs");
  const text = await runConnector("gmail_draft", { to: "a@b.c", subject: "Hi", body: "Hello" }, { workspace: os.tmpdir() });
  assert.match(text, /Not sent|Draft/i);
  assert.doesNotMatch(text, /sent successfully/i);
});
