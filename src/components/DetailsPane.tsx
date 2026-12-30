import { useEffect, useState } from "react";
import type { SaathiBot } from "../lib/bots";
import { loadJobs, loadResults, listRecentRuns } from "../lib/github";
import { loadLibraryIndex } from "../lib/library";
import { loadSkillCache } from "../lib/skills";
import { HELPERS } from "../mascots/cast";
import type { AppSettings, JobRecord, ResultItem } from "../types";
import { ActivityView } from "./ActivityView";
import { MemoryView } from "./MemoryView";
import { LibraryView } from "./LibraryView";
import { RoutinesView } from "./RoutinesView";

const TABS = ["Overview", "Routines", "Media", "Computer", "Members"] as const;

export function DetailsPane({
  settings,
  bot,
  onBot,
  onClose,
}: {
  settings: AppSettings;
  bot: SaathiBot;
  onBot: (next: SaathiBot) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [results, setResults] = useState<ResultItem[]>([]);
  const pages = loadLibraryIndex().filter((file) => file.folder === "Pages" || file.mimeType === "text/html");
  const skills = loadSkillCache().filter((skill) => skill.enabled);

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) return;
    void loadJobs(settings).then((file) => setJobs(file.jobs || [])).catch(() => {});
    void loadResults(settings).then((file) => setResults(file.items || [])).catch(() => {});
    void listRecentRuns(settings).catch(() => {});
  }, [settings]);

  return (
    <aside className="gb-details">
      <header className="gb-details-head">
        <strong>Details</strong>
        <button onClick={onClose}>Close</button>
      </header>
      <div className="gb-details-tabs">
        {TABS.map((item) => (
          <button key={item} className={tab === item ? "on" : ""} onClick={() => setTab(item)}>{item}</button>
        ))}
      </div>
      {tab === "Overview" && (
        <div className="gb-details-body">
          <label>Bot name<input value={bot.name} onChange={(e) => onBot({ ...bot, name: e.target.value })} /></label>
          <label>Bot description<textarea rows={3} value={bot.description} onChange={(e) => onBot({ ...bot, description: e.target.value })} /></label>
          <label>Character
            <select value={bot.characterId} onChange={(e) => onBot({ ...bot, characterId: e.target.value as SaathiBot["characterId"] })}>
              {HELPERS.map((helper) => <option key={helper.id} value={helper.id}>{helper.name}</option>)}
            </select>
          </label>
          <MemoryView botId={bot.id} />
          <p className="muted">{skills.length} skills enabled · {pages.length} pages</p>
        </div>
      )}
      {tab === "Routines" && <RoutinesView settings={settings} />}
      {tab === "Media" && <LibraryView settings={settings} onAttach={() => {}} />}
      {tab === "Computer" && (
        <div className="gb-details-body">
          <p>Background jobs run on the GitHub Actions computer.</p>
          <ActivityView settings={settings} />
          <h3>Live jobs</h3>
          {jobs.slice(0, 8).map((job) => <p key={job.id}>{job.title} · {job.status}</p>)}
          <h3>Recent results</h3>
          {results.slice(0, 6).map((item) => <p key={item.id}>{item.title}</p>)}
        </div>
      )}
      {tab === "Members" && (
        <div className="gb-details-body">
          <p><strong>{settings.displayName}</strong> · you</p>
          {HELPERS.map((helper) => <p key={helper.id}>{helper.name} · character</p>)}
        </div>
      )}
    </aside>
  );
}
