import { fetchRecentMail } from "./mail.mjs";
import { notify } from "./notify.mjs";
import { nowIso, readJson, uid, writeJson } from "./io.mjs";

const KIND_RULES = [
  { kind: "electricity", re: /electric|bijli|torrent|adanielectric|bescom|mseb|uppcl|power bill/i },
  { kind: "recharge", re: /recharge|prepaid|dth|jio|airtel|\bvi\b|vodafone|tata play|dish tv/i },
  { kind: "credit-card", re: /credit card|card statement|hdfc card|sbi card|icici card|axis card/i },
  { kind: "broadband", re: /broadband|fiber|fibre|wifi|act fibernet|jiofiber|airtel xstream/i },
  { kind: "insurance", re: /insurance|premium|policy|\blic\b|health cover/i },
  { kind: "emi", re: /\bemi\b|loan instal|loan installment|equated monthly/i },
];

export function classifyBill(text) {
  return KIND_RULES.find((rule) => rule.re.test(text))?.kind || "other";
}

export function extractAmount(text) {
  const match = text.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i);
  return match ? match[1].replace(/,/g, "") : "";
}

export function extractDueDate(text) {
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const dmy = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return "";
}

export function billFromMail(mail) {
  const text = `${mail.from} ${mail.subject} ${mail.snippet}`;
  const kind = classifyBill(text);
  if (kind === "other" && !(/bill|due date|amount due/i.test(text) && extractAmount(text))) return null;
  return {
    id: uid("bill"),
    kind,
    title: mail.subject || "Bill",
    amount: extractAmount(text),
    dueDate: extractDueDate(text),
    source: mail.from,
    paid: false,
    createdAt: nowIso(),
  };
}

function daysUntil(dueDate) {
  if (!dueDate) return null;
  const due = new Date(`${dueDate}T00:00:00+05:30`);
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due.getTime() - start.getTime()) / 86400000);
}

export async function scanBills({ force = false } = {}) {
  const file = await readJson("routines/bills.json", { bills: [] });
  let inbox = { messages: [] };
  try {
    inbox = await fetchRecentMail(20, 0);
  } catch (err) {
    if (!force) throw err;
  }
  for (const mail of inbox.messages || []) {
    const bill = billFromMail(mail);
    if (!bill) continue;
    const exists = (file.bills || []).some((b) => b.title === bill.title && b.amount === bill.amount && b.dueDate === bill.dueDate);
    if (!exists) file.bills.unshift(bill);
  }
  const alerts = [];
  for (const bill of file.bills || []) {
    if (bill.paid) continue;
    const days = daysUntil(bill.dueDate);
    if (days === 3 && !bill.reminded3) {
      bill.reminded3 = true;
      alerts.push(`${bill.title}: ₹${bill.amount || "?"} due in 3 days (${bill.dueDate})`);
    }
    if (days === 1 && !bill.reminded1) {
      bill.reminded1 = true;
      alerts.push(`${bill.title}: ₹${bill.amount || "?"} due tomorrow (${bill.dueDate})`);
    }
  }
  await writeJson("routines/bills.json", file);
  if (alerts.length) await notify("Bill reminder", alerts.join("\n"));
  return { bills: file.bills || [], alerts };
}
