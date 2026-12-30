import { useEffect, useState } from "react";
import { dispatchWorkflow, readJsonFile, writeJsonFile } from "../lib/github";
import { uid } from "../lib/ids";
import { loadPriceWatches, savePriceWatches, shopName, type PriceWatch } from "../lib/prices";
import type { AppSettings } from "../types";
import { MiniChart } from "./MiniChart";

export function PricesView({ settings }: { settings: AppSettings }) {
  const [watches, setWatches] = useState<PriceWatch[]>(() => loadPriceWatches());
  const [url, setUrl] = useState("");
  const [target, setTarget] = useState("");
  const [drop, setDrop] = useState("10");
  const [status, setStatus] = useState("");

  function commit(next: PriceWatch[]) {
    setWatches(next);
    savePriceWatches(next);
    if (settings.githubToken) void writeJsonFile(settings, "routines/prices.json", { watches: next }, "Update price watches from Saathi").catch(() => {});
  }

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) return;
    void readJsonFile(settings, "routines/prices.json", { watches: [] as PriceWatch[] })
      .then((file) => {
        if (file.watches?.length) {
          setWatches(file.watches);
          savePriceWatches(file.watches);
        }
      })
      .catch(() => {});
  }, [settings]);

  if (!settings.connectors.prices) {
    return (
      <div className="page">
        <h1>Prices</h1>
        <p className="muted">Turn on Price drop watcher in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Price drop watcher</h1>
      <p className="muted">Paste an Amazon.in, Flipkart, or other product link. GitHub Actions checks the price. If a CAPTCHA appears, you complete it.</p>
      <section className="card">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.amazon.in/..." />
        <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Target price" />
        <input value={drop} onChange={(e) => setDrop(e.target.value)} placeholder="Drop %" />
        <button
          className="primary"
          onClick={() => {
            if (!/^https?:\/\//i.test(url)) return;
            commit([
              {
                id: uid("prc"),
                url: url.trim(),
                title: shopName(url),
                targetPrice: target ? Number(target) : undefined,
                dropPercent: Number(drop) || 10,
                enabled: true,
                history: [],
                createdAt: new Date().toISOString(),
              },
              ...watches,
            ]);
            setUrl("");
          }}
        >
          Watch price
        </button>
      </section>
      {watches.map((watch) => (
        <section key={watch.id} className="card">
          <strong>{watch.title}</strong>
          <p className="muted">{watch.url}</p>
          <p>{watch.lastPrice != null ? `₹${watch.lastPrice}` : "Waiting for the first check"}</p>
          <MiniChart values={watch.history.map((p) => p.price)} />
          <div className="row-actions">
            <button onClick={() => dispatchWorkflow(settings, "worker.yml", {}).then(() => setStatus("Price check started.")).catch((err) => setStatus(String(err.message || err)))}>Check now</button>
            <button onClick={() => commit(watches.map((w) => (w.id === watch.id ? { ...w, enabled: !w.enabled } : w)))}>{watch.enabled ? "On" : "Off"}</button>
            <button onClick={() => commit(watches.filter((w) => w.id !== watch.id))}>Delete</button>
          </div>
        </section>
      ))}
      <p className="hint">{status}</p>
    </div>
  );
}
