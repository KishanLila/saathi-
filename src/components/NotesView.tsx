import { useEffect, useState } from "react";
import { writeJsonFile } from "../lib/github";
import { uid } from "../lib/ids";
import { scheduleNativeAlarm } from "../lib/native";
import {
  dueTodos,
  ensureNotifyPermission,
  loadNotes,
  loadTodos,
  notifyLocal,
  parseReminder,
  saveNotes,
  saveTodos,
  type NoteItem,
  type TodoItem,
} from "../lib/notes";
import { offerUndo } from "../lib/undo";
import type { AppSettings } from "../types";

const HEALTH: { kind: TodoItem["kind"]; text: string; hours: number }[] = [
  { kind: "water", text: "Drink a glass of water", hours: 2 },
  { kind: "medicine", text: "Take scheduled medicine", hours: 8 },
  { kind: "walk", text: "Walk or stretch for 5 minutes", hours: 3 },
  { kind: "sleep", text: "Start winding down for sleep", hours: 24 },
];

export function NotesView({ settings }: { settings: AppSettings }) {
  const [notes, setNotes] = useState<NoteItem[]>(() => loadNotes());
  const [todos, setTodos] = useState<TodoItem[]>(() => loadTodos());
  const [note, setNote] = useState("");
  const [todo, setTodo] = useState("");
  const [due, setDue] = useState("");
  const [status, setStatus] = useState("");

  function commitTodos(next: TodoItem[]) {
    setTodos(next);
    saveTodos(next);
    if (settings.githubToken) void writeJsonFile(settings, "routines/health.json", { todos: next }, "Update health and to-do list from Saathi").catch(() => {});
  }

  async function addReminder(text: string, dueAt?: string, kind: TodoItem["kind"] = "todo") {
    const item: TodoItem = { id: uid("todo"), text, dueAt, done: false, kind };
    commitTodos([item, ...todos]);
    if (dueAt) {
      await ensureNotifyPermission();
      await scheduleNativeAlarm(item.id, text, dueAt);
    }
  }

  useEffect(() => {
    const tick = () => {
      for (const item of dueTodos(loadTodos())) {
        notifyLocal("Reminder", item.text);
      }
    };
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, []);

  if (!settings.connectors.notes) {
    return (
      <div className="page">
        <h1>Notes</h1>
        <p className="muted">Turn on Notes, to-do, and health in Connectors.</p>
      </div>
    );
  }

  const week = todos.filter((item) => item.done).length;

  return (
    <div className="page">
      <h1>Notes, to-do, and health</h1>
      <section className="card">
        <h2>Quick note</h2>
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        <button
          className="primary"
          onClick={() => {
            if (!note.trim()) return;
            const next = [{ id: uid("note"), text: note.trim(), createdAt: new Date().toISOString() }, ...notes];
            setNotes(next);
            saveNotes(next);
            setNote("");
          }}
        >
          Save note
        </button>
        {notes.map((item) => (
          <p key={item.id}>
            {item.text}{" "}
            <button className="danger" onClick={() => {
              if (!confirm("Delete this note? You can undo this from the snackbar.")) return;
              const previous = notes;
              const next = notes.filter((n) => n.id !== item.id);
              setNotes(next);
              saveNotes(next);
              offerUndo("Note deleted", () => { setNotes(previous); saveNotes(previous); });
            }}>Delete</button>
          </p>
        ))}
      </section>
      <section className="card">
        <h2>To-do and reminders</h2>
        <p className="muted">Say or type “remind me to call Ravi at 6”, “याद दिलाना”, or “યાદ અપાવજો”.</p>
        <input
          value={todo}
          onChange={(e) => setTodo(e.target.value)}
          placeholder="Task or reminder"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !todo.trim()) return;
            const parsed = parseReminder(todo);
            const dueAt = parsed?.dueAt.toISOString() || (due ? new Date(due).toISOString() : undefined);
            void addReminder(parsed?.title || todo.trim(), dueAt).then(() => {
              setTodo("");
              setDue("");
              setStatus(dueAt ? "Reminder saved. You will get a local notification." : "To-do saved.");
            });
          }}
        />
        <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        <button
          className="primary"
          onClick={() => {
            if (!todo.trim()) return;
            const parsed = parseReminder(todo);
            const dueAt = parsed?.dueAt.toISOString() || (due ? new Date(due).toISOString() : undefined);
            void addReminder(parsed?.title || todo.trim(), dueAt).then(() => {
              setTodo("");
              setDue("");
              setStatus(dueAt ? "Reminder saved. You will get a local notification." : "To-do saved.");
            });
          }}
        >
          Add
        </button>
        {todos.map((item) => (
          <div key={item.id} className="watch-row">
            <label className="check">
              <input type="checkbox" checked={item.done} onChange={() => commitTodos(todos.map((t) => (t.id === item.id ? { ...t, done: !t.done } : t)))} />
              {item.text}
            </label>
            <span className="muted">{item.dueAt ? new Date(item.dueAt).toLocaleString("en-IN") : ""}</span>
            <button
              onClick={() => {
                const until = new Date(Date.now() + 15 * 60000).toISOString();
                commitTodos(todos.map((t) => (t.id === item.id ? { ...t, snoozedUntil: until } : t)));
                void scheduleNativeAlarm(item.id, item.text, until);
              }}
            >
              Snooze 15m
            </button>
          </div>
        ))}
      </section>
      <section className="card">
        <h2>Health nudges</h2>
        <div className="row-actions">
          {HEALTH.map((item) => (
            <button
              key={item.kind}
              onClick={() => {
                const dueAt = new Date(Date.now() + item.hours * 3600000).toISOString();
                void addReminder(item.text, dueAt, item.kind);
              }}
            >
              {item.text}
            </button>
          ))}
        </div>
        <p className="muted">Weekly check-in: {week} tasks done. {todos.filter((t) => !t.done).length} still open.</p>
      </section>
      <p className="hint">{status}</p>
    </div>
  );
}
