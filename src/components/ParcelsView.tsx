import { useEffect, useState } from "react";
import { emitHelperEvent } from "../lib/events";
import { dispatchWorkflow, loadParcels, loadRoutines, loadSuggestions, saveParcels, saveRoutines, saveSuggestions } from "../lib/github";
import { t } from "../lib/i18n";
import { uid } from "../lib/ids";
import { detectCarrier, trackFromBrowser, type ParcelRecord, type Suggestion } from "../lib/parcels";
import type { AppSettings, Routine } from "../types";

export function ParcelsView({ settings }: { settings: AppSettings }) {
  const [parcels, setParcels] = useState<ParcelRecord[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [number, setNumber] = useState("");
  const [status, setStatus] = useState("");

  async function refresh() {
    if (!settings.githubOwner || !settings.githubRepo) {
      setStatus(t(settings.uiLang, "needRepo"));
      return;
    }
    try {
      const file = await loadParcels(settings);
      const next = file.parcels || [];
      setParcels((prev) => {
        if (prev.length && next[0] && next[0].statusText !== prev.find((p) => p.id === next[0].id)?.statusText) {
          emitHelperEvent({ kind: "parcel", title: `${next[0].carrierLabel}: ${next[0].statusText}` });
        }
        return next;
      });
      const sug = await loadSuggestions(settings);
      setSuggestions(sug.suggestions || []);
      setStatus("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 25000);
    return () => window.clearInterval(timer);
  }, [settings]);

  async function addParcel() {
    const guess = detectCarrier(number);
    if (!guess.trackingNumber) return;
    const parcel: ParcelRecord = {
      id: uid("pcl"),
      trackingNumber: guess.trackingNumber,
      carrier: guess.id,
      carrierLabel: guess.label,
      title: `${guess.label} parcel`,
      source: "manual",
      status: "pending",
      statusText: "Waiting for the first check",
      timeline: [],
      createdAt: new Date().toISOString(),
      suggestedRoutine: true,
    };
    try {
      const tracked = await trackFromBrowser(guess.trackingNumber, settings.connectors, guess.id);
      parcel.status = tracked.status;
      parcel.statusText = tracked.statusText;
      parcel.timeline = tracked.timeline;
      parcel.lastCheckedAt = new Date().toISOString();
    } catch {
      parcel.statusText = "Queued for the GitHub Actions checker";
    }
    const next = { parcels: [parcel, ...parcels] };
    setParcels(next.parcels);
    await saveParcels(settings, next);
    const suggestion: Suggestion = {
      id: `sug_parcel_${parcel.id}`,
      kind: "parcel_watch",
      title: `Check ${parcel.carrierLabel} ${parcel.trackingNumber} every 3 hours until delivered`,
      parcelId: parcel.id,
      routine: {
        name: `Watch parcel ${parcel.trackingNumber}`,
        prompt: `Check parcel ${parcel.trackingNumber} and report status changes. Stop after delivery.`,
        enabled: true,
        schedule: { type: "interval", everyHours: 3 },
        kind: "parcels",
        notify: true,
        useConnectors: true,
      },
    };
    const sugFile = { suggestions: [suggestion, ...suggestions] };
    setSuggestions(sugFile.suggestions);
    await saveSuggestions(settings, sugFile);
    setNumber("");
    if (settings.githubToken) {
      await dispatchWorkflow(settings, "worker.yml", { force_parcels: "1" }).catch(() => {});
    }
    emitHelperEvent({ kind: "parcel", title: `Watching ${parcel.trackingNumber}` });
  }

  async function accept(suggestion: Suggestion) {
    const routines = await loadRoutines(settings);
    const routine: Routine = {
      id: uid("rt"),
      name: suggestion.routine.name,
      prompt: suggestion.routine.prompt,
      enabled: true,
      schedule: suggestion.routine.schedule,
      provider: settings.provider === "demo" || settings.provider === "local" ? "gemini" : settings.provider,
      model: settings.models[settings.provider === "local" || settings.provider === "demo" ? "gemini" : settings.provider],
      notify: true,
      useConnectors: true,
      kind: (suggestion.routine.kind as Routine["kind"]) || "prompt",
    };
    await saveRoutines(settings, { ...routines, routines: [routine, ...routines.routines] });
    const next = { suggestions: suggestions.filter((s) => s.id !== suggestion.id) };
    setSuggestions(next.suggestions);
    await saveSuggestions(settings, next);
    setStatus("Routine saved. GitHub Actions will run it.");
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "parcels")}</h1>
      <p className="muted">Add a tracking number, or let mail checks pick up Amazon, Flipkart, Meesho, and Myntra shipments. Delivered parcels are removed after the status is reported.</p>
      <section className="card">
        <label>
          {t(settings.uiLang, "trackingNumber")}
          <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="EE123456789IN" />
        </label>
        {number && <p className="hint">{detectCarrier(number).label}</p>}
        <button className="primary" onClick={() => void addParcel()}>
          {t(settings.uiLang, "addParcel")}
        </button>
        <button onClick={() => dispatchWorkflow(settings, "worker.yml", { force_parcels: "1" }).then(() => setStatus("Parcel check started.")).catch((e) => setStatus(String(e.message || e)))}>
          {t(settings.uiLang, "checkParcels")}
        </button>
        <p className="hint">{status}</p>
      </section>
      {suggestions.length > 0 && (
        <section className="card">
          <h2>{t(settings.uiLang, "suggestions")}</h2>
          {suggestions.map((suggestion) => (
            <div key={suggestion.id} className="suggestion">
              <p>{suggestion.title}</p>
              <button className="primary" onClick={() => void accept(suggestion)}>
                {t(settings.uiLang, "acceptRoutine")}
              </button>
            </div>
          ))}
        </section>
      )}
      {parcels.map((parcel) => (
        <section key={parcel.id} className="card">
          <strong>
            {parcel.carrierLabel} · {parcel.trackingNumber}
          </strong>
          <p>{parcel.statusText}</p>
          <ol className="timeline">
            {(parcel.timeline || []).map((event, index) => (
              <li key={`${parcel.id}-${index}`}>
                <span className="muted">{event.at}</span> {event.status} {event.detail}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
