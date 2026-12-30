import { completePrompt } from "./ai.mjs";
import { fetchRecentMail } from "./mail.mjs";
import { notify } from "./notify.mjs";
import { loadJobProfilePrompt } from "./profile.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

async function weather(place) {
  try {
    const res = await fetch(`https://wttr.in/${encodeURIComponent(place)}?format=3`);
    if (res.ok) return await res.text();
  } catch {
    /* ignore */
  }
  return `Weather for ${place} is unavailable.`;
}

async function news(feed) {
  try {
    const res = await fetch(feed);
    const xml = await res.text();
    return [...xml.matchAll(/<title>([^<]+)<\/title>/g)].slice(1, 6).map((m) => m[1]);
  } catch {
    return [];
  }
}

export async function buildMorningBrief() {
  const profile = await loadJobProfilePrompt();
  const cityMatch = profile.match(/City:\s*(.+)/);
  const place = cityMatch?.[1]?.trim() || "Delhi";
  const parcels = await readJson("routines/parcels.json", { parcels: [] });
  const bills = await readJson("routines/bills.json", { bills: [] });
  let mail = "Mail check skipped.";
  try {
    const inbox = await fetchRecentMail(8, 0);
    mail = (inbox.messages || []).map((m) => `${m.from}: ${m.subject}`).join("\n") || "No new mail.";
  } catch (err) {
    mail = err instanceof Error ? err.message : String(err);
  }
  const due = (bills.bills || []).filter((b) => !b.paid).slice(0, 6);
  const parcelLines = (parcels.parcels || []).slice(0, 6).map((p) => `${p.trackingNumber}: ${p.statusText}`);
  const headlines = await news("https://feeds.bbci.co.uk/news/world/asia/india/rss.xml");
  const weatherLine = await weather(place);
  const prompt = [
    `Weather: ${weatherLine}`,
    `Mail:\n${mail}`,
    `Parcels:\n${parcelLines.join("\n") || "None"}`,
    `Bills:\n${due.map((b) => `${b.title} ₹${b.amount || "?"} due ${b.dueDate || "?"}`).join("\n") || "None"}`,
    `News:\n${headlines.join("\n") || "None"}`,
    profile,
    "Write a short morning brief in the user's language. Use Asia/Kolkata time.",
  ].join("\n\n");
  const body = await completePrompt({
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    prompt,
    system: "You are Saathi. Write a concise morning brief.",
  });
  const brief = { updatedAt: nowIso(), place, body, weather: weatherLine };
  await writeJson("routines/brief.json", brief);
  await notify("Morning brief", body);
  return brief;
}
