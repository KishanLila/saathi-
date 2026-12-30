export function istParts(date = new Date()) {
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
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: weekdayMap[parts.weekday] ?? 0,
  };
}

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  return h * 60 + m;
}

export function isRoutineDue(routine, lastRunAt, now = new Date()) {
  if (!routine?.enabled) return false;
  if (routine.trigger && routine.trigger !== "schedule") return false;
  const schedule = routine.schedule || {};
  const ist = istParts(now);
  if (schedule.type === "interval") {
    const hours = Number(schedule.everyHours) || 1;
    if (!lastRunAt) return true;
    return now.getTime() - new Date(lastRunAt).getTime() >= hours * 3600 * 1000;
  }
  if (schedule.type === "weekly") {
    if (ist.weekday !== Number(schedule.weekday ?? 1)) return false;
  }
  const dueMinutes = timeToMinutes(schedule.time || "08:00");
  if (ist.minutes < dueMinutes) return false;
  if (!lastRunAt) return true;
  const last = istParts(new Date(lastRunAt));
  return last.date !== ist.date;
}

export function isMailDue(config, lastRunAt, now = new Date()) {
  if (!config?.enabled) return false;
  const hours = Number(config.everyHours) || 2;
  if (!lastRunAt) return true;
  return now.getTime() - new Date(lastRunAt).getTime() >= hours * 3600 * 1000;
}
