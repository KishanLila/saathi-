import { useEffect, useState } from "react";
import {
  dispatchWorkflow,
  loadMailConfig,
  loadResults,
  loadRoutines,
  loadState,
  loadSuggestions,
  saveMailConfig,
  saveRoutines,
  saveSuggestions,
} from "../lib/github";
import { t } from "../lib/i18n";
import { uid } from "../lib/ids";
import type { Suggestion } from "../lib/parcels";
import { formatIst, nextRunLabel } from "../lib/schedule";
import { offerUndo } from "../lib/undo";
import type { AppSettings, MailConfig, ResultItem, Routine, RoutinesFile } from "../types";

const TEMPLATES: { id: string; title: string; routine: Omit<Routine, "id" | "provider" | "model"> }[] = [
  {
    id: "tpl-mail",
    title: "Daily mail summary at 8:00 IST",
    routine: {
      name: "Daily mail summary",
      prompt: "Summarise important unread email. Do not send any reply.",
      enabled: true,
      schedule: { type: "daily", time: "08:00" },
      notify: true,
      useConnectors: true,
      kind: "mail",
    },
  },
  {
    id: "tpl-parcels",
    title: "Check parcels every 3 hours until delivered",
    routine: {
      name: "Parcel status checks",
      prompt: "Check all active parcels and report status changes. Stop watching a parcel after delivery.",
      enabled: true,
      schedule: { type: "interval", everyHours: 3 },
      notify: true,
      useConnectors: true,
      kind: "parcels",
    },
  },
  {
    id: "tpl-morning",
    title: "Morning brief at 8:00 IST",
    routine: {
      name: "Morning brief",
      prompt: "Give me a short morning brief for India: weather, calendar, mail, parcels, bills, and news.",
      enabled: false,
      schedule: { type: "daily", time: "08:00" },
      notify: true,
      useConnectors: true,
      kind: "brief",
    },
  },
  {
    id: "tpl-bills",
    title: "Bill reminders twice a day",
    routine: {
      name: "Bill reminders",
      prompt: "Check bills and remind 3 days and 1 day before due dates.",
      enabled: true,
      schedule: { type: "interval", everyHours: 12 },
      notify: true,
      useConnectors: true,
      kind: "bills",
    },
  },
  {
    id: "tpl-prices",
    title: "Price drop checks every 6 hours",
    routine: {
      name: "Price drop watcher",
      prompt: "Check watched product prices and alert on a drop.",
      enabled: true,
      schedule: { type: "interval", everyHours: 6 },
      notify: true,
      useConnectors: true,
      kind: "prices",
    },
  },
  {
    id: "tpl-occasions",
    title: "Birthday and festival reminder at 8:00 IST",
    routine: {
      name: "Birthdays and festivals",
      prompt: "Remind me of tomorrow's birthdays and festivals and draft greetings.",
      enabled: true,
      schedule: { type: "daily", time: "08:00" },
      notify: true,
      useConnectors: true,
      kind: "occasions",
    },
  },
  {
    id: "tpl-markets",
    title: "Market watch every hour",
    routine: {
      name: "Market watcher",
      prompt: "Check the watchlist and alert on a price cross or percent move.",
      enabled: true,
      schedule: { type: "interval", everyHours: 1 },
      notify: true,
      useConnectors: true,
      kind: "markets",
    },
  },
  {
    id: "tpl-deriv",
    title: "Deriv contract close check every hour",
    routine: {
      name: "Deriv close alerts",
      prompt: "Read Deriv balance and alert when an open contract closes. Never place a trade.",
      enabled: false,
      schedule: { type: "interval", everyHours: 1 },
      notify: true,
      useConnectors: true,
      kind: "deriv",
    },
  },
  {
    id: "tpl-pnr",
    title: "Waitlisted PNR check every 3 hours",
    routine: {
      name: "PNR watch",
      prompt: "Check saved PNRs. Alert on confirmation or chart preparation. Stop after the journey date.",
      enabled: true,
      schedule: { type: "interval", everyHours: 3 },
      notify: true,
      useConnectors: true,
      kind: "trains",
    },
  },
  {
    id: "tpl-health",
    title: "Weekly health check-in on Sunday 18:00 IST",
    routine: {
      name: "Weekly check-in",
      prompt: "Summarise the week's to-dos and health nudges.",
      enabled: true,
      schedule: { type: "weekly", weekday: 0, time: "18:00" },
      notify: true,
      useConnectors: false,
      kind: "health",
    },
  },
  {
    id: "tpl-water",
    title: "Water nudge every 2 hours",
    routine: {
      name: "Water nudge",
      prompt: "Remind me to drink water.",
      enabled: false,
      schedule: { type: "interval", everyHours: 2 },
      notify: true,
      useConnectors: false,
      kind: "health",
    },
  },
  {
    id: "tpl-news",
    title: "Evening India news at 7:00 IST",
    routine: {
      name: "Evening news",
      prompt: "Give me the main India news headlines with links.",
      enabled: true,
      schedule: { type: "daily", time: "19:00" },
      notify: true,
      useConnectors: true,
      kind: "prompt",
    },
  },
];

export function RoutinesView({ settings }: { settings: AppSettings }) {
  const [file, setFile] = useState<RoutinesFile>({ timezone: "Asia/Kolkata", routines: [] });
  const [mail, setMail] = useState<MailConfig | null>(null);
  const [state, setState] = useState<{ routines: Record<string, { lastRunAt?: string; status?: string }>; mail: { lastRunAt?: string | null } }>({
    routines: {},
    mail: {},
  });
  const [history, setHistory] = useState<ResultItem[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Routine | null>(null);
  const [name, setName] = useState("Morning brief");
  const [prompt, setPrompt] = useState("Give me a short morning brief for India: weather in Delhi, top news, and anything I should remember.");
  const [kind, setKind] = useState<"daily" | "interval" | "weekly">("daily");
  const [time, setTime] = useState("08:00");
  const [hours, setHours] = useState(6);
  const [trigger, setTrigger] = useState<Routine["trigger"]>("schedule");
  const [pageUrl, setPageUrl] = useState("");
  const [emailFrom, setEmailFrom] = useState("");
  const [githubRepo, setGithubRepo] = useState("");

  async function refresh() {
    if (!settings.githubOwner || !settings.githubRepo) {
      setStatus(t(settings.uiLang, "needRepo"));
      return;
    }
    try {
      setFile(await loadRoutines(settings));
      setMail(await loadMailConfig(settings));
      setState(await loadState(settings));
      const results = await loadResults(settings);
      setHistory(results.items || []);
      setSuggestions((await loadSuggestions(settings)).suggestions || []);
      setStatus("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void refresh();
  }, [settings]);

  function blankRoutine(partial: Partial<Routine> & { name: string; prompt: string; schedule: Routine["schedule"] }): Routine {
    return {
      id: uid("rt"),
      provider: settings.provider === "demo" || settings.provider === "local" ? "gemini" : settings.provider,
      model: settings.models[settings.provider === "local" || settings.provider === "demo" ? "gemini" : settings.provider],
      enabled: true,
      notify: true,
      useConnectors: true,
      ...partial,
    };
  }

  async function saveAll(next: RoutinesFile) {
    setFile(next);
    await saveRoutines(settings, next);
  }

  async function addRoutine() {
    const owned = file.routines.filter((routine) => (routine.botId || settings.activeBotId) === settings.activeBotId);
    if (owned.length >= 50) {
      setStatus("This bot already has 50 routines.");
      return;
    }
    const routine = blankRoutine({
      name,
      prompt,
      schedule: kind === "interval" ? { type: "interval", everyHours: hours } : kind === "weekly" ? { type: "weekly", weekday: 1, time } : { type: "daily", time },
      botId: settings.activeBotId,
      trigger: trigger || "schedule",
      pageUrl,
      emailFrom,
      githubRepo,
      webhookKey: trigger === "webhook" ? uid("hook") : undefined,
      runs: [],
    });
    await saveAll({ ...file, routines: [routine, ...file.routines] });
    setStatus("Saved to the repo.");
  }

  async function acceptSuggestion(suggestion: Suggestion) {
    const routine = blankRoutine({
      name: suggestion.routine.name,
      prompt: suggestion.routine.prompt,
      schedule: suggestion.routine.schedule,
      kind: (suggestion.routine.kind as Routine["kind"]) || "prompt",
    });
    await saveAll({ ...file, routines: [routine, ...file.routines] });
    const left = suggestions.filter((s) => s.id !== suggestion.id);
    setSuggestions(left);
    await saveSuggestions(settings, { suggestions: left });
  }

  async function enableTemplate(id: string) {
    const tpl = TEMPLATES.find((item) => item.id === id);
    if (!tpl) return;
    if (file.routines.some((r) => r.name === tpl.routine.name)) {
      setStatus("That template is already in the list.");
      return;
    }
    await saveAll({ ...file, routines: [blankRoutine(tpl.routine), ...file.routines] });
    if (tpl.routine.kind === "mail" && mail) {
      const nextMail = { ...mail, enabled: true };
      setMail(nextMail);
      await saveMailConfig(settings, nextMail);
    }
  }

  async function runNow(routine: Routine) {
    const run = { at: new Date().toISOString(), status: "running" as const, detail: "Test started" };
    const nextRuns = [run, ...(routine.runs || [])].slice(0, 20);
    await saveAll({ ...file, routines: file.routines.map((row) => (row.id === routine.id ? { ...row, runs: nextRuns } : row)) });
    if (routine.kind === "mail" || routine.trigger === "email") {
      await dispatchWorkflow(settings, "mail.yml", { force: "1" });
    } else {
      await dispatchWorkflow(settings, "worker.yml", { force_parcels: routine.kind === "parcels" ? "1" : "0" });
    }
    setStatus(`Started ${routine.name}.`);
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "routines")}</h1>
      <p className="muted">{t(settings.uiLang, "routinesHint")}</p>
      <p className="hint">{status}</p>
      <p><a href="#/activity">Open activity, job history, and security checks</a></p>

      <section className="card">
        <h2>Ready-made templates</h2>
        {TEMPLATES.map((tpl) => (
          <div key={tpl.id} className="suggestion">
            <p>{tpl.title}</p>
            <button onClick={() => void enableTemplate(tpl.id)}>Turn on</button>
          </div>
        ))}
      </section>

      {suggestions.length > 0 && (
        <section className="card">
          <h2>{t(settings.uiLang, "suggestions")}</h2>
          {suggestions.map((suggestion) => (
            <div key={suggestion.id} className="suggestion">
              <p>{suggestion.title}</p>
              <button className="primary" onClick={() => void acceptSuggestion(suggestion)}>{t(settings.uiLang, "acceptRoutine")}</button>
            </div>
          ))}
        </section>
      )}

      {mail && (
        <section className="card">
          <div className="skill-head">
            <div>
              <strong>Mail checks</strong>
              <p className="muted">Every {mail.everyHours} hours · last run {formatIst(state.mail?.lastRunAt)}</p>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={mail.enabled}
                onChange={(e) => {
                  const next = { ...mail, enabled: e.target.checked };
                  setMail(next);
                  void saveMailConfig(settings, next);
                }}
              />
              On
            </label>
          </div>
          <button onClick={() => dispatchWorkflow(settings, "mail.yml", { force: "1" }).then(() => setStatus("Mail check started.")).catch((e) => setStatus(String(e.message || e)))}>
            Run now
          </button>
        </section>
      )}

      <section className="card">
        <h2>New routine</h2>
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Prompt<textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
        <label>When to run
          <select value={trigger} onChange={(e) => setTrigger(e.target.value as Routine["trigger"])}>
            <option value="schedule">Schedule</option>
            <option value="email">Email to the bot</option>
            <option value="webhook">Webhook</option>
            <option value="github">GitHub</option>
            <option value="page">Page monitor</option>
          </select>
        </label>
        {trigger === "page" && <label>Page URL<input value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} placeholder="https://" /></label>}
        {trigger === "email" && <label>Allowed sender<input value={emailFrom} onChange={(e) => setEmailFrom(e.target.value)} placeholder="name@example.com" /></label>}
        {trigger === "github" && <label>GitHub repository<input value={githubRepo} onChange={(e) => setGithubRepo(e.target.value)} placeholder="owner/repo" /></label>}
        {trigger === "schedule" && <label>Schedule
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="daily">Daily at a time</option>
            <option value="interval">Every N hours</option>
            <option value="weekly">Weekly on Monday</option>
          </select>
        </label>}
        {trigger === "schedule" && kind !== "interval" && <label>Time (IST)<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>}
        {trigger === "schedule" && kind === "interval" && <label>Every N hours<input type="number" min={1} value={hours} onChange={(e) => setHours(Number(e.target.value))} /></label>}
        <button className="primary" onClick={() => void addRoutine()}>Save routine</button>
      </section>

      {file.routines.map((routine) => {
        const last = state.routines?.[routine.id];
        return (
          <section key={routine.id} className="card">
            <div className="skill-head">
              <div>
                <strong>{routine.name}</strong>
                <p className="muted">{routine.enabled ? (routine.trigger || "schedule") : "Paused"} · next {nextRunLabel(routine.schedule, last?.lastRunAt, routine.enabled)}</p>
                <p className="muted">Last run {formatIst(last?.lastRunAt)} · {last?.status || "not run yet"}</p>
                {routine.trigger === "webhook" && <p className="muted">Webhook key {routine.webhookKey}</p>}
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={routine.enabled}
                  onChange={() => void saveAll({ ...file, routines: file.routines.map((r) => (r.id === routine.id ? { ...r, enabled: !r.enabled } : r)) })}
                />
                {routine.enabled ? "Pause" : "Resume"}
              </label>
            </div>
            <p>{routine.prompt}</p>
            <div className="row-actions">
              <button onClick={() => setEditing(routine)}>Edit</button>
              <button onClick={() => void runNow(routine).catch((e) => setStatus(String(e.message || e)))}>Test</button>
              <button onClick={() => {
                if (!confirm(`Delete “${routine.name}”? You can undo this from the snackbar.`)) return;
                const previous = file;
                void saveAll({ ...file, routines: file.routines.filter((r) => r.id !== routine.id) });
                offerUndo("Routine deleted", () => saveAll(previous));
              }}>Delete routine</button>
            </div>
            <details>
              <summary>Run history</summary>
              {(routine.runs || []).slice(0, 20).map((run) => (
                <p key={run.at} className="muted">{formatIst(run.at)} · {run.status} · {run.detail || routine.name}</p>
              ))}
              {history.filter((item) => item.title === routine.name || item.body.includes(routine.name)).slice(0, 20).map((item) => (
                <p key={item.id} className="muted">{formatIst(item.createdAt)} · {item.status} · {item.title}</p>
              ))}
            </details>
          </section>
        );
      })}

      {editing && (
        <section className="card">
          <h2>Edit {editing.name}</h2>
          <label>Name<input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
          <label>Prompt<textarea rows={4} value={editing.prompt} onChange={(e) => setEditing({ ...editing, prompt: e.target.value })} /></label>
          <label>Schedule
            <select
              value={editing.schedule.type}
              onChange={(e) => {
                const type = e.target.value as Routine["schedule"]["type"];
                if (type === "interval") setEditing({ ...editing, schedule: { type: "interval", everyHours: 3 } });
                else if (type === "weekly") setEditing({ ...editing, schedule: { type: "weekly", weekday: 1, time: "08:00" } });
                else setEditing({ ...editing, schedule: { type: "daily", time: "08:00" } });
              }}
            >
              <option value="daily">Daily at a time</option>
              <option value="interval">Every N hours</option>
              <option value="weekly">Weekly on Monday</option>
            </select>
          </label>
          {editing.schedule.type !== "interval" && (
            <label>Time (IST)
              <input
                type="time"
                value={editing.schedule.time}
                onChange={(e) => setEditing({ ...editing, schedule: { ...editing.schedule, time: e.target.value } as Routine["schedule"] })}
              />
            </label>
          )}
          {editing.schedule.type === "interval" && (
            <label>Every N hours
              <input
                type="number"
                min={1}
                value={editing.schedule.everyHours}
                onChange={(e) => setEditing({ ...editing, schedule: { type: "interval", everyHours: Number(e.target.value) } })}
              />
            </label>
          )}
          <button
            className="primary"
            onClick={() => {
              void saveAll({ ...file, routines: file.routines.map((r) => (r.id === editing.id ? editing : r)) });
              setEditing(null);
            }}
          >
            Save changes
          </button>
        </section>
      )}
    </div>
  );
}
