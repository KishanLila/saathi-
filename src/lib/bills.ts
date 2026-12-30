export type BillKind = "electricity" | "recharge" | "credit-card" | "broadband" | "insurance" | "emi" | "other";

export interface BillRecord {
  id: string;
  kind: BillKind;
  title: string;
  amount: string;
  dueDate: string;
  source: string;
  paid: boolean;
  reminded3?: boolean;
  reminded1?: boolean;
  createdAt: string;
}

const KIND_RULES: { kind: BillKind; re: RegExp }[] = [
  { kind: "electricity", re: /electric|bijli|torrent|adanielectric|bescom|mseb|uppcl|power bill/i },
  { kind: "recharge", re: /recharge|prepaid|dth|jio|airtel|vi\b|vodafone|tata play|dish tv/i },
  { kind: "credit-card", re: /credit card|card statement|hdfc card|sbi card|icici card|axis card/i },
  { kind: "broadband", re: /broadband|fiber|fibre|wifi|act fibernet|jiofiber|airtel xstream/i },
  { kind: "insurance", re: /insurance|premium|policy|lic\b|health cover/i },
  { kind: "emi", re: /\bemi\b|loan instal|loan installment|equated monthly/i },
];

export function classifyBill(text: string): BillKind {
  return KIND_RULES.find((rule) => rule.re.test(text))?.kind || "other";
}

export function extractAmount(text: string): string {
  const match = text.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) || text.match(/\b([0-9][0-9,]{2,}(?:\.\d{2})?)\s*(?:rs|inr)\b/i);
  return match ? match[1].replace(/,/g, "") : "";
}

export function extractDueDate(text: string, now = new Date()): string {
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const dmy = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const named = text.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(20\d{2})\b/i);
  if (named) {
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const month = String(months.indexOf(named[2].slice(0, 3).toLowerCase()) + 1).padStart(2, "0");
    return `${named[3]}-${month}-${named[1].padStart(2, "0")}`;
  }
  if (/due/i.test(text)) {
    const soon = new Date(now.getTime() + 7 * 86400000);
    return soon.toISOString().slice(0, 10);
  }
  return "";
}

export function looksLikeBill(text: string): boolean {
  return classifyBill(text) !== "other" || (/bill|due date|amount due|payment due/i.test(text) && Boolean(extractAmount(text)));
}

export function daysUntil(dueDate: string, now = new Date()): number | null {
  if (!dueDate) return null;
  const due = new Date(`${dueDate}T00:00:00+05:30`);
  const today = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - start.getTime()) / 86400000);
}

const BILLS_KEY = "lumen.bills.v1";

export function loadBills(): BillRecord[] {
  try {
    return JSON.parse(localStorage.getItem(BILLS_KEY) || "[]") as BillRecord[];
  } catch {
    return [];
  }
}

export function saveBills(bills: BillRecord[]): void {
  localStorage.setItem(BILLS_KEY, JSON.stringify(bills));
}

export function billFromMail(mail: { from: string; subject: string; snippet: string }, now = new Date()): BillRecord | null {
  const text = `${mail.from} ${mail.subject} ${mail.snippet}`;
  if (!looksLikeBill(text)) return null;
  return {
    id: `bill_${Math.random().toString(36).slice(2, 10)}`,
    kind: classifyBill(text),
    title: mail.subject || "Bill",
    amount: extractAmount(text),
    dueDate: extractDueDate(text, now),
    source: mail.from,
    paid: false,
    createdAt: now.toISOString(),
  };
}
