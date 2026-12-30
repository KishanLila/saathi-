import { decryptJson } from "./crypto.mjs";
import { notify } from "./notify.mjs";
import { readJson } from "./io.mjs";

export const FESTIVALS = [
  { name: "Uttarayan", date: "2026-01-14" },
  { name: "Holi", date: "2026-03-04" },
  { name: "Raksha Bandhan", date: "2026-08-28" },
  { name: "Navratri", date: "2026-10-11" },
  { name: "Diwali", date: "2026-11-08" },
  { name: "Uttarayan", date: "2027-01-14" },
  { name: "Holi", date: "2027-03-22" },
  { name: "Raksha Bandhan", date: "2027-08-17" },
  { name: "Navratri", date: "2027-09-30" },
  { name: "Diwali", date: "2027-10-29" },
  { name: "Uttarayan", date: "2028-01-15" },
  { name: "Holi", date: "2028-03-11" },
  { name: "Raksha Bandhan", date: "2028-08-05" },
  { name: "Navratri", date: "2028-10-19" },
  { name: "Diwali", date: "2028-10-17" },
];

export function tomorrowIst(now = new Date()) {
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  ist.setDate(ist.getDate() + 1);
  return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, "0")}-${String(ist.getDate()).padStart(2, "0")}`;
}

export function greetings(name, kind) {
  if (kind === "festival") {
    return [`Happy ${name}!`, `${name} की हार्दिक शुभकामनाएँ!`, `${name} ની હાર્દિક શુભેચ્છાઓ!`];
  }
  if (kind === "anniversary") {
    return [`Happy anniversary, ${name}!`, `सालगिरह की शुभकामनाएँ, ${name}!`, `લગ્નની વર્ષગાંઠની શુભેચ્છાઓ, ${name}!`];
  }
  return [`Happy birthday, ${name}!`, `जन्मदिन मुबारक, ${name}!`, `જન્મદિવસની શુભેચ્છાઓ, ${name}!`];
}

async function loadOccasions() {
  const raw = await readJson("routines/profile.json", null);
  if (!raw?.encrypted || !process.env.RESULTS_PASSPHRASE) return [];
  try {
    const profile = decryptJson(raw, process.env.RESULTS_PASSPHRASE);
    return profile.occasions || [];
  } catch {
    return [];
  }
}

export async function checkOccasions(now = new Date()) {
  const day = tomorrowIst(now);
  const lines = [];
  for (const festival of FESTIVALS.filter((f) => f.date === day)) {
    lines.push(`${festival.name} is tomorrow.\n${greetings(festival.name, "festival").join("\n")}`);
  }
  for (const occasion of await loadOccasions()) {
    if (String(occasion.date || "").slice(5) === day.slice(5)) {
      lines.push(`${occasion.name}'s ${occasion.kind} is tomorrow.\n${greetings(occasion.name, occasion.kind).join("\n")}`);
    }
  }
  if (lines.length) await notify("Tomorrow's greeting", lines.join("\n\n"));
  return lines;
}
