import { mkdir } from "node:fs/promises";
import path from "node:path";
import { completePrompt } from "./lib/ai.mjs";
import { runAgentJob } from "./lib/agent.mjs";
import { encryptJson } from "./lib/crypto.mjs";
import { nowIso, readJson, uid, writeJson, ROOT } from "./lib/io.mjs";
import { fetchRecentMail } from "./lib/mail.mjs";
import { notify } from "./lib/notify.mjs";
import { isMailDue, isRoutineDue } from "./lib/schedule.mjs";
import { detectLanguage, languageInstruction } from "./lib/language.mjs";
import { checkParcels, ingestMailShipments } from "./lib/parcel-worker.mjs";
import { clearChallengeReply } from "./lib/challenge.mjs";
import { loadSkills, skillCatalog } from "./lib/skills.mjs";
import { ingestJobFiles } from "./lib/library.mjs";
import { botNameFromEnv, loadJobProfilePrompt } from "./lib/profile.mjs";
import { scanBills } from "./lib/bills.mjs";
import { checkPrices } from "./lib/prices.mjs";
import { buildMorningBrief } from "./lib/brief.mjs";
import { checkOccasions } from "./lib/occasions.mjs";
import { checkMarkets } from "./lib/markets.mjs";
import { checkDerivCloses } from "./lib/deriv.mjs";
import { checkJourneys } from "./lib/trains.mjs";
import { checkGovtApplications } from "./lib/govt.mjs";
import { runHealthCheckin } from "./lib/health.mjs";
import { ChallengeError } from "./lib/challenge.mjs";

const args = new Set(process.argv.slice(2));
const modeArg = process.argv.find((a) => a.startsWith("--mode="))?.slice(7) || "routines,jobs,agent";
const modes = new Set(modeArg.split(",").map((s) => s.trim()).filter(Boolean));
if (args.has("--mail")) modes.add("mail");

const SYSTEM =
  `You are ${botNameFromEnv()}, a personal companion for the user in India. Use Asia/Kolkata time. Reply in the same language the prompt uses: English, Hindi, Gujarati, Hinglish, or Gujlish. Be concise. Sign messages with the user's name when that fits.`;

async function loadResults() {
  return readJson("routines/results.json", { updatedAt: null, encrypted: false, items: [] });
}

async function saveResults(items) {
  const trimmed = items.slice(0, 80);
  const passphrase = process.env.RESULTS_PASSPHRASE;
  if (passphrase) {
    const blob = encryptJson({ items: trimmed }, passphrase);
    await writeJson("routines/results.json", blob);
  } else {
    await writeJson("routines/results.json", { updatedAt: nowIso(), encrypted: false, items: trimmed });
  }
}

async function appendResult(item) {
  const current = await loadResults();
  const items = current.encrypted ? [] : current.items || [];
  items.unshift(item);
  await saveResults(items);
}

async function runRoutines() {
  const file = await readJson("routines/routines.json", { timezone: "Asia/Kolkata", routines: [] });
  const state = await readJson("routines/state.json", { routines: {}, mail: {}, jobs: {} });
  let changed = false;
  for (const routine of file.routines || []) {
    const last = state.routines?.[routine.id]?.lastRunAt;
    if (routine.trigger === "page" && routine.enabled && routine.pageUrl) {
      const due = !last || Date.now() - new Date(last).getTime() >= 15 * 60 * 1000;
      if (!due) continue;
      const started = nowIso();
      try {
        const html = await fetch(routine.pageUrl).then((res) => res.text());
        const stamp = String(html.length) + ":" + html.slice(0, 80);
        const prev = state.routines?.[routine.id]?.stamp;
        state.routines[routine.id] = { lastRunAt: started, status: "ok", stamp };
        changed = true;
        if (prev && prev !== stamp) {
          await appendResult({ id: uid("res"), kind: "routine", title: routine.name, body: `The watched page changed: ${routine.pageUrl}`, createdAt: started, status: "ok" });
          if (routine.notify !== false) await notify(`Routine: ${routine.name}`, "The watched page changed.");
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await appendResult({ id: uid("res"), kind: "routine", title: routine.name, body: message, createdAt: started, status: "error" });
        state.routines[routine.id] = { lastRunAt: started, status: "error" };
        changed = true;
      }
      continue;
    }
    if (routine.trigger === "github" && routine.enabled) {
      const due = !last || Date.now() - new Date(last).getTime() >= 10 * 60 * 1000;
      if (!due) continue;
    } else if (routine.trigger === "email" && routine.enabled) {
      const due = !last || Date.now() - new Date(last).getTime() >= 15 * 60 * 1000;
      if (!due) continue;
    } else if (routine.trigger === "webhook") {
      continue;
    } else if (!isRoutineDue(routine, last)) continue;
    const started = nowIso();
    try {
      if (routine.kind === "mail") {
        await runMail(true);
        const fresh = await readJson("routines/state.json", { routines: {}, mail: {}, jobs: {} });
        state.mail = fresh.mail;
        state.routines[routine.id] = { lastRunAt: started, status: "ok" };
        changed = true;
        continue;
      }
      if (routine.kind === "parcels") {
        const checked = await checkParcels({ force: true });
        const body = checked.changes.length
          ? checked.changes.map((p) => `${p.trackingNumber}: ${p.statusText}`).join("\n")
          : "No parcel status changes.";
        await appendResult({ id: uid("res"), kind: "parcel", title: routine.name, body, createdAt: started, status: "ok" });
        if (routine.notify !== false && checked.changes.length) await notify(`Routine: ${routine.name}`, body);
        state.routines[routine.id] = { lastRunAt: started, status: "ok" };
        changed = true;
        continue;
      }
      const special = await runSpecialRoutine(routine, started);
      if (special) {
        state.routines[routine.id] = { lastRunAt: started, status: special };
        changed = true;
        continue;
      }
      const skills = skillCatalog(await loadSkills());
      const profile = await loadJobProfilePrompt();
      const body = await completePrompt({
        provider: routine.provider,
        model: routine.model,
        prompt: routine.prompt,
        system: `${SYSTEM}\n${languageInstruction(detectLanguage(routine.prompt))}\n${skills}\n${profile}`,
      });
      await appendResult({
        id: uid("res"),
        kind: "routine",
        title: routine.name,
        body,
        createdAt: started,
        status: "ok",
      });
      if (routine.notify !== false) await notify(`Routine: ${routine.name}`, body);
      state.routines[routine.id] = { lastRunAt: started, status: "ok" };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await appendResult({
        id: uid("res"),
        kind: "routine",
        title: routine.name,
        body: message,
        createdAt: started,
        status: "error",
      });
      state.routines[routine.id] = { lastRunAt: started, status: "error" };
    }
    changed = true;
  }
  if (changed) await writeJson("routines/state.json", state);
}

async function runJobs() {
  const file = await readJson("routines/jobs.json", { jobs: [] });
  const wanted = process.env.JOB_ID;
  let changed = false;
  const challenges = await readJson("routines/challenges.json", { challenges: [] });
  for (const job of file.jobs || []) {
    if (job.status === "needs_user") {
      const answered = (challenges.challenges || []).find((c) => c.jobId === job.id && c.status === "answered" && c.reply);
      if (!answered) continue;
      job.status = "queued";
      job.challengeReply = answered.reply;
      job.challengeId = answered.id;
      job.resumeNote = "The user completed the security check. Continue the task. Do not ask them to bypass anything.";
    }
    if (job.status !== "queued") continue;
    if (wanted && job.id !== wanted) continue;
    job.status = "running";
    job.updatedAt = nowIso();
    await writeJson("routines/jobs.json", file);
    try {
      if (job.kind === "agent" || modes.has("agent") && job.kind === "agent") {
        const workspaceRoot = path.join(ROOT, ".lumen-workspace");
        await mkdir(workspaceRoot, { recursive: true });
        const result = await runAgentJob(job, workspaceRoot);
        if (result.paused) {
          job.status = "needs_user";
          job.result = result.text;
          job.log = result.log;
          job.challengeId = result.challenge?.id;
          await appendResult({
            id: uid("res"),
            kind: "challenge",
            title: "Security check needs you",
            body: `${result.text}\n${result.challenge?.url || ""}`,
            createdAt: nowIso(),
            status: "ok",
          });
          await notify(`${botNameFromEnv()} needs you`, result.text);
          job.updatedAt = nowIso();
          changed = true;
          continue;
        }
        job.status = "done";
        job.result = result.text;
        job.log = result.log;
        job.files = result.files;
        job.challengeReply = "";
        const stored = await ingestJobFiles(result.workspace, result.files || [], "Jobs");
        await appendResult({
          id: uid("res"),
          kind: "agent",
          title: job.title,
          body: `${result.text}\n\nFiles: ${(result.files || []).join(", ") || "none"}`,
          createdAt: nowIso(),
          status: "ok",
          files: stored.map((f) => f.repoPath || f.name),
        });
        await notify(`Job done: ${job.title}`, result.text);
      } else {
        const profile = await loadJobProfilePrompt();
        const body = await completePrompt({
          provider: job.provider,
          model: job.model,
          prompt: job.prompt,
          system: `${SYSTEM}\n${profile}`,
        });
        job.status = "done";
        job.result = body;
        await appendResult({
          id: uid("res"),
          kind: "job",
          title: job.title,
          body,
          createdAt: nowIso(),
          status: "ok",
        });
        await notify(`Job done: ${job.title}`, body);
      }
    } catch (err) {
      job.status = "failed";
      job.error = err instanceof Error ? err.message : String(err);
      await appendResult({
        id: uid("res"),
        kind: job.kind === "agent" ? "agent" : "job",
        title: job.title,
        body: job.error,
        createdAt: nowIso(),
        status: "error",
      });
      await notify(`Job failed: ${job.title}`, job.error);
    }
    job.updatedAt = nowIso();
    changed = true;
  }
  if (changed) await writeJson("routines/jobs.json", file);
}

async function runMail(force = false) {
  const config = await readJson("routines/mail.json", { enabled: false, everyHours: 2 });
  const state = await readJson("routines/state.json", { routines: {}, mail: { lastRunAt: null, lastUid: 0 }, jobs: {} });
  if (!force && !isMailDue(config, state.mail?.lastRunAt)) return;
  if (!config.enabled && !force) return;
  try {
    const inbox = await fetchRecentMail(config.maxEmails || 12, state.mail?.lastUid || 0);
    if (!inbox.messages.length) {
      state.mail = { lastRunAt: nowIso(), lastUid: inbox.lastUid || state.mail?.lastUid || 0 };
      await writeJson("routines/state.json", state);
      return;
    }
    await ingestMailShipments(inbox.messages);
    await scanBills({ force: true }).catch(() => {});
    const digest = inbox.messages.map((m) => `From: ${m.from}\nSubject: ${m.subject}\n${m.snippet}`).join("\n\n");
    const profile = await loadJobProfilePrompt();
    const body = await completePrompt({
      provider: config.provider,
      model: config.model,
      prompt: `Summarise these emails for the user. Mark important ones. Do not send any reply.\n\n${digest}`,
      system: `${SYSTEM}\n${profile}`,
    });
    await appendResult({
      id: uid("res"),
      kind: "mail",
      title: "Mail summary",
      body,
      createdAt: nowIso(),
      status: "ok",
    });
    if (config.notify !== false) await notify("Mail summary", body);
    state.mail = { lastRunAt: nowIso(), lastUid: inbox.lastUid };
    await writeJson("routines/state.json", state);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await appendResult({
      id: uid("res"),
      kind: "mail",
      title: "Mail summary",
      body: message,
      createdAt: nowIso(),
      status: "error",
    });
    state.mail = { ...(state.mail || {}), lastRunAt: nowIso() };
    await writeJson("routines/state.json", state);
  }
}

async function runSpecialRoutine(routine, started) {
  const handlers = {
    bills: async () => {
      const checked = await scanBills({ force: true });
      return checked.alerts.join("\n") || "No bill reminders due.";
    },
    brief: async () => (await buildMorningBrief()).body,
    prices: async () => {
      const checked = await checkPrices();
      return checked.alerts.join("\n") || "No price alerts.";
    },
    occasions: async () => (await checkOccasions()).join("\n\n") || "No birthdays or festivals tomorrow.",
    markets: async () => {
      const checked = await checkMarkets();
      return checked.alerts.join("\n") || "No market alerts.";
    },
    deriv: async () => {
      const checked = await checkDerivCloses();
      if (checked.skipped) return "Add DERIV_API_TOKEN and DERIV_APP_ID secrets for background Deriv checks.";
      return checked.closed.join("\n") || `Balance ${checked.snapshot?.balance ?? "?"} ${checked.snapshot?.currency || ""}`.trim();
    },
    trains: async () => {
      const checked = await checkJourneys();
      return checked.alerts.join("\n") || "No PNR changes.";
    },
    govt: async () => {
      const checked = await checkGovtApplications();
      return checked.alerts.join("\n") || "No government application updates.";
    },
    health: async () => runHealthCheckin(),
  };
  const run = handlers[routine.kind];
  if (!run) return null;
  try {
    const body = await run();
    const kindMap = { bills: "bill", prices: "price", occasions: "occasion", markets: "market", trains: "train", govt: "govt", health: "health", deriv: "deriv", brief: "brief" };
    await appendResult({ id: uid("res"), kind: kindMap[routine.kind] || "routine", title: routine.name, body, createdAt: started, status: "ok" });
    if (routine.notify !== false) await notify(`Routine: ${routine.name}`, body);
    return "ok";
  } catch (err) {
    if (err instanceof ChallengeError || err?.name === "ChallengeError") {
      await appendResult({
        id: uid("res"),
        kind: "challenge",
        title: "Security check needs you",
        body: err.challenge?.prompt || err.message,
        createdAt: started,
        status: "ok",
      });
      await notify(`${botNameFromEnv()} needs you`, err.challenge?.prompt || err.message);
      return "needs_user";
    }
    const message = err instanceof Error ? err.message : String(err);
    await appendResult({ id: uid("res"), kind: "routine", title: routine.name, body: message, createdAt: started, status: "error" });
    return "error";
  }
}

async function runWatchers() {
  const jobs = [
    ["bills", () => scanBills({ force: true })],
    ["prices", () => checkPrices()],
    ["markets", () => checkMarkets()],
    ["deriv", () => checkDerivCloses()],
    ["trains", () => checkJourneys()],
    ["govt", () => checkGovtApplications()],
    ["occasions", () => checkOccasions()],
  ];
  for (const [name, run] of jobs) {
    try {
      await run();
    } catch (err) {
      if (err instanceof ChallengeError || err?.name === "ChallengeError") {
        await appendResult({
          id: uid("res"),
          kind: "challenge",
          title: "Security check needs you",
          body: `${name}: ${err.challenge?.prompt || err.message}`,
          createdAt: nowIso(),
          status: "ok",
        });
        await notify(`${botNameFromEnv()} needs you`, err.challenge?.prompt || err.message);
        continue;
      }
      console.error(name, err);
    }
  }
}

async function resumeAnsweredChallenges() {
  const file = await readJson("routines/challenges.json", { challenges: [] });
  for (const challenge of file.challenges || []) {
    if (challenge.status !== "answered" || !challenge.reply) continue;
    if (challenge.jobId) continue;
    if (challenge.parcelId) {
      await checkParcels({ force: true });
      await clearChallengeReply(challenge.id);
    } else {
      await runWatchers();
      await clearChallengeReply(challenge.id);
    }
  }
}

async function main() {
  if (modes.has("routines")) await runRoutines();
  if (modes.has("jobs") || modes.has("agent")) await runJobs();
  if (modes.has("mail")) await runMail(process.env.FORCE_MAIL === "1");
  if (modes.has("parcels") || modes.has("routines")) await checkParcels({ force: process.env.FORCE_PARCELS === "1" });
  if (modes.has("routines") || modes.has("watchers")) await runWatchers();
  await resumeAnsweredChallenges();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
