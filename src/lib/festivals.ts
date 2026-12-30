export interface Festival {
  id: string;
  name: string;
  date: string;
  greetings: { en: string; hi: string; gu: string };
}

export interface Occasion {
  id: string;
  name: string;
  kind: "birthday" | "anniversary";
  date: string;
  notes?: string;
}

export const FESTIVALS: Festival[] = [
  fest("uttarayan-2026", "Uttarayan", "2026-01-14"),
  fest("holi-2026", "Holi", "2026-03-04"),
  fest("rakhi-2026", "Raksha Bandhan", "2026-08-28"),
  fest("navratri-2026", "Navratri", "2026-10-11"),
  fest("diwali-2026", "Diwali", "2026-11-08"),
  fest("uttarayan-2027", "Uttarayan", "2027-01-14"),
  fest("holi-2027", "Holi", "2027-03-22"),
  fest("rakhi-2027", "Raksha Bandhan", "2027-08-17"),
  fest("navratri-2027", "Navratri", "2027-09-30"),
  fest("diwali-2027", "Diwali", "2027-10-29"),
  fest("uttarayan-2028", "Uttarayan", "2028-01-15"),
  fest("holi-2028", "Holi", "2028-03-11"),
  fest("rakhi-2028", "Raksha Bandhan", "2028-08-05"),
  fest("navratri-2028", "Navratri", "2028-10-19"),
  fest("diwali-2028", "Diwali", "2028-10-17"),
];

function fest(id: string, name: string, date: string): Festival {
  return {
    id,
    name,
    date,
    greetings: {
      en: `Happy ${name}! Wishing you joy and good health.`,
      hi: `${name} की हार्दिक शुभकामनाएँ!`,
      gu: `${name} ની હાર્દિક શુભેચ્છાઓ!`,
    },
  };
}

export function upcomingFestivals(from = new Date(), days = 400): Festival[] {
  const start = from.toISOString().slice(0, 10);
  const end = new Date(from.getTime() + days * 86400000).toISOString().slice(0, 10);
  return FESTIVALS.filter((f) => f.date >= start && f.date <= end);
}

export function tomorrowIst(now = new Date()): string {
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  ist.setDate(ist.getDate() + 1);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  const d = String(ist.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function occasionFallsOn(occasion: Occasion, isoDate: string): boolean {
  return occasion.date.slice(5) === isoDate.slice(5);
}

export function greetingFor(name: string, kind: string): { en: string; hi: string; gu: string } {
  if (kind === "anniversary") {
    return {
      en: `Happy anniversary, ${name}!`,
      hi: `सालगिरह की शुभकामनाएँ, ${name}!`,
      gu: `લગ્નની વર્ષગાંઠની શુભેચ્છાઓ, ${name}!`,
    };
  }
  return {
    en: `Happy birthday, ${name}!`,
    hi: `जन्मदिन मुबारक, ${name}!`,
    gu: `જન્મદિવસની શુભેચ્છાઓ, ${name}!`,
  };
}
