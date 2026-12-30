import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

test("worker runs a queued prompt job with mock AI", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lumen-worker-"));
  await mkdir(path.join(root, "routines"));
  await writeFile(path.join(root, "routines/routines.json"), JSON.stringify({ timezone: "Asia/Kolkata", routines: [] }));
  await writeFile(path.join(root, "routines/jobs.json"), JSON.stringify({
    jobs: [{ id: "job1", kind: "prompt", title: "Hi", prompt: "Say hi", status: "queued", createdAt: new Date().toISOString(), provider: "gemini", model: "demo" }],
  }));
  await writeFile(path.join(root, "routines/results.json"), JSON.stringify({ updatedAt: null, encrypted: false, items: [] }));
  await writeFile(path.join(root, "routines/state.json"), JSON.stringify({ routines: {}, mail: {}, jobs: {} }));
  await writeFile(path.join(root, "routines/mail.json"), JSON.stringify({ enabled: false }));
  await writeFile(path.join(root, "routines/parcels.json"), JSON.stringify({ parcels: [] }));
  await writeFile(path.join(root, "routines/challenges.json"), JSON.stringify({ challenges: [] }));
  await writeFile(path.join(root, "routines/suggestions.json"), JSON.stringify({ suggestions: [] }));

  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.resolve("scripts/worker.mjs"), "--mode=jobs"], {
      env: { ...process.env, LUMEN_ROOT: root, WORKER_MOCK_AI: "1" },
      stdio: "inherit",
    });
    child.on("close", resolve);
  });
  assert.equal(code, 0);
  const jobs = JSON.parse(await readFile(path.join(root, "routines/jobs.json"), "utf8"));
  assert.equal(jobs.jobs[0].status, "done");
  const results = JSON.parse(await readFile(path.join(root, "routines/results.json"), "utf8"));
  assert.equal(results.items[0].kind, "job");
});
