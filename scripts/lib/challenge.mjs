import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, nowIso, readJson, uid, writeJson } from "./io.mjs";

const CAPTCHA = /captcha|recaptcha|hcaptcha|i am not a robot|verify you are human/i;
const OTP = /\b(otp|one[-\s]?time password|verification code|enter the code|2fa|two[-\s]?factor)\b/i;
const LOGIN = /\b(sign in|log in|login|password|username)\b/i;
const QUESTION = /security question|secret question|what is your|mother'?s maiden/i;

export class ChallengeError extends Error {
  constructor(challenge) {
    super(`Needs you: ${challenge.kind}`);
    this.name = "ChallengeError";
    this.challenge = challenge;
  }
}

export function classifyChallenge(text, extras = {}) {
  const blob = `${text || ""} ${extras.html || ""}`;
  if (extras.hasCaptcha || CAPTCHA.test(blob)) return "captcha";
  if (extras.hasOtp || OTP.test(blob)) return "otp";
  if (extras.hasQuestion || QUESTION.test(blob)) return "security_question";
  if (extras.hasPassword || (LOGIN.test(blob) && extras.hasPasswordField)) return "login";
  return null;
}

export async function inspectPage(page) {
  const text = await page.innerText("body").catch(() => "");
  const html = await page.content().catch(() => "");
  const hasCaptcha = Boolean(
    (await page.$("iframe[src*='recaptcha'], iframe[src*='hcaptcha'], .g-recaptcha, #captcha, input[name*='captcha' i]")) ||
      CAPTCHA.test(text),
  );
  const hasOtp = Boolean(await page.$("input[autocomplete='one-time-code'], input[name*='otp' i], input[id*='otp' i]")) || OTP.test(text);
  const hasPasswordField = Boolean(await page.$("input[type='password']"));
  const hasQuestion = QUESTION.test(text);
  const kind = classifyChallenge(text, { html, hasCaptcha, hasOtp, hasQuestion, hasPasswordField });
  return { kind, text: text.slice(0, 1500), url: page.url() };
}

export async function pauseForChallenge(page, meta = {}) {
  const info = await inspectPage(page);
  if (!info.kind) return null;
  const id = uid("ch");
  const shotRel = `routines/screenshots/${id}.png`;
  await mkdir(path.join(ROOT, "routines/screenshots"), { recursive: true });
  await page.screenshot({ path: path.join(ROOT, shotRel), fullPage: true }).catch(() => {});
  const challenge = {
    id,
    jobId: meta.jobId || "",
    parcelId: meta.parcelId || "",
    kind: info.kind,
    url: info.url,
    prompt: promptFor(info.kind),
    screenshot: shotRel,
    pageText: info.text,
    status: "waiting",
    reply: "",
    createdAt: nowIso(),
  };
  const file = await readJson("routines/challenges.json", { challenges: [] });
  file.challenges = [challenge, ...(file.challenges || []).filter((c) => c.status === "waiting" || c.status === "answered")].slice(0, 20);
  await writeJson("routines/challenges.json", file);
  throw new ChallengeError(challenge);
}

export async function openCheckedPage(url, opts = {}) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  if (opts.fillTracking) {
    const box = page.locator("input[type='text'], input[type='search'], input[name*='track' i], input[id*='track' i]").first();
    if (await box.count()) {
      await box.fill(opts.fillTracking).catch(() => {});
      await page.keyboard.press("Enter").catch(() => {});
      await page.waitForTimeout(1500);
    }
  }
  if (opts.reply) await applyReply(page, opts.reply);
  await pauseForChallenge(page, opts);
  return page;
}

export async function applyReply(page, reply) {
  const value = typeof reply === "string" ? reply : reply?.answer || reply?.otp || reply?.password || "";
  if (!value) return;
  const selectors = [
    "input[autocomplete='one-time-code']",
    "input[name*='otp' i]",
    "input[name*='captcha' i]",
    "input[type='password']",
    "input[type='text']",
    "textarea",
  ];
  for (const selector of selectors) {
    const field = page.locator(selector).first();
    if (await field.count()) {
      await field.fill(String(value)).catch(() => {});
      break;
    }
  }
  if (reply && typeof reply === "object" && reply.username) {
    const user = page.locator("input[type='email'], input[name*='user' i], input[type='text']").first();
    if (await user.count()) await user.fill(String(reply.username)).catch(() => {});
  }
  const submit = page.locator("button[type='submit'], input[type='submit'], button:has-text('Verify'), button:has-text('Submit'), button:has-text('Continue')").first();
  if (await submit.count()) await submit.click().catch(() => {});
  await page.waitForTimeout(1500);
}

export async function clearChallengeReply(id) {
  const file = await readJson("routines/challenges.json", { challenges: [] });
  file.challenges = (file.challenges || []).map((c) => (c.id === id ? { ...c, reply: "", status: "resolved", resolvedAt: nowIso() } : c));
  await writeJson("routines/challenges.json", file);
}

function promptFor(kind) {
  if (kind === "captcha") return "A CAPTCHA appeared. Look at the screenshot and type the answer. Saathi will not solve or bypass it.";
  if (kind === "otp") return "A one-time password or 2FA code is needed. Type the code you received.";
  if (kind === "login") return "A login page appeared. Enter the details yourself. Saathi will not bypass the login.";
  return "A security question appeared. Type the answer yourself.";
}

export async function writeChallengeNote(challenge) {
  await writeFile(
    path.join(ROOT, "routines/screenshots", `${challenge.id}.txt`),
    `${challenge.kind}\n${challenge.url}\n${challenge.prompt}\n`,
  ).catch(() => {});
}
