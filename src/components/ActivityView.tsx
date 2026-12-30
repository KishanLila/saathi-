import { useEffect, useState } from "react";
import { emitHelperEvent } from "../lib/events";
import {
  dispatchWorkflow,
  listRecentRuns,
  loadChallenges,
  loadJobs,
  loadResults,
  loadScreenshotDataUrl,
  saveChallenges,
  saveJobs,
  type ChallengeRecord,
} from "../lib/github";
import { t } from "../lib/i18n";
import type { AppSettings, JobRecord, ResultItem } from "../types";
import { Markdown } from "./Markdown";

export function ActivityView({ settings }: { settings: AppSettings }) {
  const [items, setItems] = useState<ResultItem[]>([]);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [challenges, setChallenges] = useState<ChallengeRecord[]>([]);
  const [shots, setShots] = useState<Record<string, string>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [runs, setRuns] = useState<{ id: number; name: string; status: string; conclusion: string | null; html_url: string }[]>([]);
  const [status, setStatus] = useState(t(settings.uiLang, "loading"));

  async function refresh() {
    try {
      const results = await loadResults(settings);
      const nextItems = results.items || [];
      setItems((prev) => {
        if (prev.length && nextItems[0] && nextItems[0].id !== prev[0]?.id) {
          emitHelperEvent({ kind: nextItems[0].kind, title: nextItems[0].title, ok: nextItems[0].status === "ok" });
        }
        return nextItems;
      });
      const jobFile = await loadJobs(settings);
      setJobs(jobFile.jobs || []);
      const challengeFile = await loadChallenges(settings);
      const waiting = (challengeFile.challenges || []).filter((c) => c.status === "waiting" || c.status === "answered");
      setChallenges(waiting);
      for (const challenge of waiting) {
        if (challenge.screenshot && !shots[challenge.id]) {
          const url = await loadScreenshotDataUrl(settings, challenge.screenshot).catch(() => "");
          if (url) setShots((prev) => ({ ...prev, [challenge.id]: url }));
        }
      }
      if (waiting.some((c) => c.status === "waiting")) {
        emitHelperEvent({ kind: "challenge", title: waiting[0].prompt });
      }
      if (settings.githubToken) setRuns(await listRecentRuns(settings));
      setStatus(`Updated ${new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) {
      setStatus(t(settings.uiLang, "needRepo"));
      return;
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 20000);
    return () => window.clearInterval(timer);
  }, [settings]);

  async function resume(challenge: ChallengeRecord) {
    const reply = (answers[challenge.id] || "").trim();
    if (!reply) return;
    const file = await loadChallenges(settings);
    const next = {
      challenges: (file.challenges || []).map((c) => (c.id === challenge.id ? { ...c, reply, status: "answered" } : c)),
    };
    await saveChallenges(settings, next);
    if (challenge.jobId) {
      const jobsFile = await loadJobs(settings);
      jobsFile.jobs = jobsFile.jobs.map((job) => (job.id === challenge.jobId ? { ...job, status: "queued" as const } : job));
      await saveJobs(settings, jobsFile);
    }
    await dispatchWorkflow(settings, "worker.yml", { job_id: challenge.jobId || "", force_parcels: challenge.parcelId ? "1" : "0" });
    setStatus("Answer sent. The job will resume on the GitHub Actions computer.");
    setAnswers((prev) => ({ ...prev, [challenge.id]: "" }));
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "activity")}</h1>
      <p className="muted">{status}</p>
      <button onClick={() => void refresh()}>{t(settings.uiLang, "refresh")}</button>
      {challenges.length > 0 && <h2>{t(settings.uiLang, "securityCheck")}</h2>}
      <p className="hint">{challenges.length ? t(settings.uiLang, "challengeHint") : ""}</p>
      {challenges.map((challenge) => (
        <section key={challenge.id} className="card">
          <strong>{challenge.kind}</strong>
          <p>{challenge.prompt}</p>
          <p className="muted">{challenge.url}</p>
          {shots[challenge.id] && <img className="attach" src={shots[challenge.id]} alt="Security check screenshot" />}
          <label>
            Your answer
            <input
              type={challenge.kind === "login" ? "password" : "text"}
              value={answers[challenge.id] || ""}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [challenge.id]: e.target.value }))}
            />
          </label>
          <button className="primary" onClick={() => void resume(challenge)}>
            {t(settings.uiLang, "sendAnswer")}
          </button>
        </section>
      ))}
      <h2>{t(settings.uiLang, "jobs")}</h2>
      {jobs.map((job) => (
        <section key={job.id} className="card">
          <strong>{job.title}</strong>
          <p className="muted">
            {job.kind} · {job.status}
          </p>
          {job.result && <Markdown text={job.result} />}
          {job.error && <p className="error-text">{job.error}</p>}
          {job.runUrl && (
            <a href={job.runUrl} target="_blank" rel="noreferrer">
              Open Actions run
            </a>
          )}
        </section>
      ))}
      <h2>{t(settings.uiLang, "results")}</h2>
      {items.map((item) => (
        <section key={item.id} className="card">
          <strong>{item.title}</strong>
          <p className="muted">
            {item.kind} · {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
          </p>
          <Markdown text={item.body} />
        </section>
      ))}
      <h2>{t(settings.uiLang, "recentRuns")}</h2>
      {runs.map((run) => (
        <p key={run.id}>
          <a href={run.html_url} target="_blank" rel="noreferrer">
            {run.name}
          </a>{" "}
          · {run.status} {run.conclusion || ""}
        </p>
      ))}
    </div>
  );
}
