import { useEffect, useState } from "react";
import { dispatchWorkflow, readJsonFile, writeJsonFile } from "../lib/github";
import { uid } from "../lib/ids";
import { journeyPassed, loadJourneys, pnrEnquiryUrl, saveJourneys, trainStatusUrl, validPnr, type Journey } from "../lib/trains";
import type { AppSettings } from "../types";

export function TrainsView({ settings }: { settings: AppSettings }) {
  const [journeys, setJourneys] = useState<Journey[]>(() => loadJourneys());
  const [pnr, setPnr] = useState("");
  const [trainNumber, setTrainNumber] = useState("");
  const [journeyDate, setJourneyDate] = useState("");
  const [status, setStatus] = useState("");

  function commit(next: Journey[]) {
    setJourneys(next);
    saveJourneys(next);
    if (settings.githubToken) {
      void writeJsonFile(settings, "routines/journeys.json", { journeys: next }, "Update saved journeys from Saathi").catch((err) => setStatus(String(err.message || err)));
    }
  }

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) return;
    void readJsonFile(settings, "routines/journeys.json", { journeys: [] as Journey[] })
      .then((file) => {
        if (file.journeys?.length) {
          setJourneys(file.journeys);
          saveJourneys(file.journeys);
        }
      })
      .catch(() => {});
  }, [settings]);

  if (!settings.connectors.trains) {
    return (
      <div className="page">
        <h1>Trains</h1>
        <p className="muted">Turn on Train and PNR in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Train and PNR</h1>
      <p className="muted">
        Status comes from official Indian Railways pages. If a CAPTCHA appears, the background job pauses and asks you. Saathi never bypasses it.
      </p>
      <section className="card">
        <label>PNR<input value={pnr} onChange={(e) => setPnr(e.target.value)} placeholder="10-digit PNR" /></label>
        <label>Train number<input value={trainNumber} onChange={(e) => setTrainNumber(e.target.value)} /></label>
        <label>Journey date<input type="date" value={journeyDate} onChange={(e) => setJourneyDate(e.target.value)} /></label>
        <button
          className="primary"
          onClick={() => {
            if (pnr && !validPnr(pnr)) {
              setStatus("PNR must be 10 digits.");
              return;
            }
            if (journeyDate && journeyPassed(journeyDate)) {
              setStatus("That journey date has already passed.");
              return;
            }
            const journey: Journey = {
              id: uid("trn"),
              pnr: pnr.trim(),
              trainNumber: trainNumber.trim(),
              trainName: "",
              journeyDate,
              from: "",
              to: "",
              status: "Saved. Background check will read the official page.",
              active: true,
            };
            commit([journey, ...journeys]);
            setPnr("");
            setStatus("Journey saved.");
          }}
        >
          Save journey
        </button>
        <p>
          <a href={pnrEnquiryUrl()} target="_blank" rel="noreferrer">Official PNR enquiry</a>
          {trainNumber ? (
            <>
              {" · "}
              <a href={trainStatusUrl(trainNumber)} target="_blank" rel="noreferrer">Live running status</a>
            </>
          ) : null}
        </p>
      </section>
      {journeys.map((journey) => (
        <section key={journey.id} className="card">
          <strong>PNR {journey.pnr || "—"}{journey.trainNumber ? ` · ${journey.trainNumber}` : ""}</strong>
          <p>{journey.status}</p>
          <p className="muted">{journey.journeyDate} {journey.active ? "watching" : "stopped"}</p>
          <div className="row-actions">
            <button
              onClick={() =>
                dispatchWorkflow(settings, "worker.yml", {})
                  .then(() => setStatus("Background check started. If a CAPTCHA appears, answer it in Activity."))
                  .catch((err) => setStatus(String(err.message || err)))
              }
            >
              Check now
            </button>
            <button onClick={() => commit(journeys.map((j) => (j.id === journey.id ? { ...j, active: !j.active } : j)))}>{journey.active ? "Stop" : "Watch"}</button>
            <button onClick={() => commit(journeys.filter((j) => j.id !== journey.id))}>Delete</button>
          </div>
        </section>
      ))}
      <p className="hint">{status}</p>
    </div>
  );
}
