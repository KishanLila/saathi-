import { useState } from "react";
import { dispatchWorkflow, writeJsonFile } from "../lib/github";
import { GOVT_GUIDES, isOfficialGovHost, loadApplications, saveApplications, type GovtApplication } from "../lib/govt";
import { uid } from "../lib/ids";
import type { AppSettings } from "../types";

export function GovtView({ settings }: { settings: AppSettings }) {
  const [apps, setApps] = useState<GovtApplication[]>(() => loadApplications());
  const [service, setService] = useState(GOVT_GUIDES[0].id);
  const [reference, setReference] = useState("");
  const [status, setStatus] = useState("");
  const guide = GOVT_GUIDES.find((g) => g.id === service) || GOVT_GUIDES[0];

  function commit(next: GovtApplication[]) {
    setApps(next);
    saveApplications(next);
    if (settings.githubToken) void writeJsonFile(settings, "routines/govt.json", { applications: next }, "Update government applications from Saathi").catch(() => {});
  }

  if (!settings.connectors.govt) {
    return (
      <div className="page">
        <h1>Government services</h1>
        <p className="muted">Turn on Government services in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Government services</h1>
      <p className="muted">Use only official .gov.in sites. Ignore SMS or WhatsApp links that ask for OTP, payment, or Aadhaar on an unknown page.</p>
      <section className="card">
        <label>
          Service
          <select value={service} onChange={(e) => setService(e.target.value)}>
            {GOVT_GUIDES.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <p>
          Official site: <a href={guide.official} target="_blank" rel="noreferrer">{guide.official}</a>
        </p>
        {!isOfficialGovHost(guide.official) && <p className="error-text">This link is not an official government host.</p>}
        <h3>Documents</h3>
        <ul>{guide.checklist.map((item) => <li key={item}>{item}</li>)}</ul>
        <h3>Form fields</h3>
        <ul>{guide.fields.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
      <section className="card">
        <h2>Track an application</h2>
        <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Reference, file, or acknowledgement number" />
        <button
          className="primary"
          onClick={() => {
            if (!reference.trim()) return;
            commit([{ id: uid("gov"), service, reference: reference.trim(), status: "Saved. Background check uses the official status page." }, ...apps]);
            setReference("");
          }}
        >
          Save reference
        </button>
        {apps.map((app) => (
          <div key={app.id} className="watch-row">
            <div>
              <strong>{app.service}</strong> {app.reference}
              <div className="muted">{app.status}</div>
            </div>
            <button
              onClick={() =>
                dispatchWorkflow(settings, "worker.yml", {})
                  .then(() => setStatus("Status check started. Complete any CAPTCHA or OTP yourself in Activity."))
                  .catch((err) => setStatus(String(err.message || err)))
              }
            >
              Check
            </button>
            <button onClick={() => commit(apps.filter((a) => a.id !== app.id))}>Delete</button>
          </div>
        ))}
      </section>
      <p className="hint">{status}</p>
    </div>
  );
}
