export interface NoteItem {
  id: string;
  text: string;
  createdAt: string;
}

export interface TodoItem {
  id: string;
  text: string;
  dueAt?: string;
  done: boolean;
  snoozedUntil?: string;
  kind?: "todo" | "water" | "medicine" | "walk" | "sleep";
}

const NOTES = "lumen.notes.v1";
const TODOS = "lumen.todos.v1";

export function loadNotes(): NoteItem[] {
  try {
    return JSON.parse(localStorage.getItem(NOTES) || "[]") as NoteItem[];
  } catch {
    return [];
  }
}

export function saveNotes(notes: NoteItem[]): void {
  localStorage.setItem(NOTES, JSON.stringify(notes));
}

export function loadTodos(): TodoItem[] {
  try {
    return JSON.parse(localStorage.getItem(TODOS) || "[]") as TodoItem[];
  } catch {
    return [];
  }
}

export function saveTodos(todos: TodoItem[]): void {
  localStorage.setItem(TODOS, JSON.stringify(todos));
}

export function parseReminder(text: string, now = new Date()): { title: string; dueAt: Date } | null {
  const raw = text.trim();
  const remind = /remind me to|याद दिला|याद रखना|યાદ અપાવ|reminder/i.test(raw);
  if (!remind && !/\bat\s+\d|\bबजे\b|\bવાગ્યે\b/i.test(raw)) return null;
  const title = raw
    .replace(/^(please\s+)?remind me to\s+/i, "")
    .replace(/मुझे\s+/i, "")
    .replace(/\s+याद दिलाना.*$/i, "")
    .replace(/મને\s+/i, "")
    .trim();
  const at = raw.match(/\b(?:at|बजे|વાગ્યે)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|बजे|વાગ્યે)?/i);
  if (!at) return null;
  let hour = Number(at[1]);
  const minute = Number(at[2] || 0);
  const mer = (at[3] || "").toLowerCase();
  if (mer === "pm" && hour < 12) hour += 12;
  if (mer === "am" && hour === 12) hour = 0;
  const due = new Date(now);
  due.setHours(hour, minute, 0, 0);
  if (due.getTime() <= now.getTime()) due.setDate(due.getDate() + 1);
  return { title: title || raw, dueAt: due };
}

export async function ensureNotifyPermission(): Promise<boolean> {
  try {
    const { isNativeApp, requestNotificationPermission } = await import("./native");
    if (isNativeApp()) {
      const status = await requestNotificationPermission();
      return status.notificationsGranted;
    }
  } catch {
    /* fall through to the browser prompt */
  }
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
}

export function notifyLocal(title: string, body: string): void {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body });
  }
}

export function dueTodos(todos: TodoItem[], now = new Date()): TodoItem[] {
  return todos.filter((todo) => {
    if (todo.done || !todo.dueAt) return false;
    if (todo.snoozedUntil && new Date(todo.snoozedUntil) > now) return false;
    return new Date(todo.dueAt) <= now;
  });
}
