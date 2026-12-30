import type { Routine, RoutineSchedule } from "../types";

function istParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: weekdayMap[parts.weekday] ?? 0,
  };
}

export function formatIst(iso?: string | null): string {
  if (!iso) return "Never";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";
}

export function nextRunLabel(schedule: RoutineSchedule, lastRunAt?: string | null, enabled = true): string {
  if (!enabled) return "Off";
  const now = new Date();
  if (schedule.type === "interval") {
    const hours = schedule.everyHours || 1;
    if (!lastRunAt) return "Due now";
    const next = new Date(new Date(lastRunAt).getTime() + hours * 3600 * 1000);
    return next.getTime() <= now.getTime() ? "Due now" : formatIst(next.toISOString());
  }
  const ist = istParts(now);
  const [h, m] = (schedule.time || "08:00").split(":").map(Number);
  const due = h * 60 + m;
  if (schedule.type === "weekly") {
    const target = schedule.weekday ?? 1;
    if (ist.weekday === target && ist.minutes < due) return `Today ${schedule.time} IST`;
    return `Next weekday ${target} ${schedule.time} IST`;
  }
  if (ist.minutes < due) return `Today ${schedule.time} IST`;
  return `Tomorrow ${schedule.time} IST`;
}

export function routineProvider(routine: Routine): string {
  return `${routine.provider} · ${routine.model}`;
}
