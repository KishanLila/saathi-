import { notify } from "./notify.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

export function weeklySummary(todos, now = new Date()) {
  const weekAgo = now.getTime() - 7 * 86400000;
  const recent = (todos || []).filter((todo) => !todo.dueAt || new Date(todo.dueAt).getTime() >= weekAgo);
  const done = recent.filter((todo) => todo.done).length;
  const open = recent.filter((todo) => !todo.done).length;
  const health = recent.filter((todo) => todo.kind && todo.kind !== "todo");
  return `Weekly check-in: ${done} done, ${open} still open. Health nudges this week: ${health.length}.`;
}

export async function runHealthCheckin() {
  const file = await readJson("routines/health.json", { todos: [], lastWeeklyAt: null });
  const body = weeklySummary(file.todos || []);
  file.lastWeeklyAt = nowIso();
  file.lastSummary = body;
  await writeJson("routines/health.json", file);
  await notify("Weekly check-in", body);
  return body;
}
