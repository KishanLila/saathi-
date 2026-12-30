import { useEffect, useState } from "react";
import { DERIV_RISK, derivSnapshot, watchDerivCloses, type DerivSnapshot } from "../lib/deriv";
import { emitHelperEvent } from "../lib/events";
import { readJsonFile, writeJsonFile } from "../lib/github";
import { uid } from "../lib/ids";
import {
  fetchCrypto,
  fetchForex,
  fetchStockFromBrowser,
  loadMarketWatches,
  marketAlert,
  saveMarketWatches,
  yahooSymbol,
  type MarketKind,
  type MarketWatch,
} from "../lib/markets";
import { notifyLocal } from "../lib/notes";
import type { AppSettings } from "../types";
import { MiniChart } from "./MiniChart";

export function MarketsView({ settings }: { settings: AppSettings }) {
  const [watches, setWatches] = useState<MarketWatch[]>(() => loadMarketWatches());
  const [kind, setKind] = useState<MarketKind>("stock");
  const [symbol, setSymbol] = useState("RELIANCE");
  const [exchange, setExchange] = useState<"NSE" | "BSE">("NSE");
  const [target, setTarget] = useState("");
  const [move, setMove] = useState("3");
  const [status, setStatus] = useState("");
  const [deriv, setDeriv] = useState<DerivSnapshot | null>(null);

  function commit(next: MarketWatch[]) {
    setWatches(next);
    saveMarketWatches(next);
    if (settings.githubOwner && settings.githubRepo && settings.githubToken) {
      void writeJsonFile(settings, "routines/markets.json", { watches: next }, "Update market watchlist from Saathi").catch(() => {});
    }
  }

  async function refreshOne(watch: MarketWatch): Promise<MarketWatch> {
    const quote =
      watch.kind === "crypto"
        ? await fetchCrypto(watch.symbol)
        : watch.kind === "forex"
          ? await fetchForex(watch.symbol)
          : await fetchStockFromBrowser(watch.symbol);
    const alert = marketAlert(watch, quote.price);
    if (alert) {
      notifyLocal("Market alert", alert);
      emitHelperEvent({ kind: "market", title: alert });
    }
    return {
      ...watch,
      lastPrice: quote.price,
      history: [...watch.history, { at: new Date().toISOString(), price: quote.price }].slice(-40),
    };
  }

  async function refreshAll() {
    const next: MarketWatch[] = [];
    for (const watch of watches) {
      try {
        next.push(watch.enabled ? await refreshOne(watch) : watch);
      } catch (err) {
        next.push(watch);
        setStatus(err instanceof Error ? err.message : String(err));
      }
    }
    commit(next);
  }

  useEffect(() => {
    if (!settings.connectors.markets) return;
    void refreshAll();
    if (settings.githubOwner && settings.githubRepo) {
      void readJsonFile(settings, "routines/markets.json", { watches: [] as MarketWatch[] }).then((file) => {
        if (file.watches?.length) {
          setWatches(file.watches);
          saveMarketWatches(file.watches);
        }
      }).catch(() => {});
    }
  }, [settings.connectors.markets]);

  useEffect(() => {
    if (!settings.connectors.deriv) return;
    return watchDerivCloses(settings, (text) => {
      notifyLocal("Deriv contract closed", text);
      emitHelperEvent({ kind: "deriv", title: text });
    });
  }, [settings.connectors.deriv, settings.connectors.derivToken, settings.connectors.derivAppId]);

  if (!settings.connectors.markets && !settings.connectors.deriv) {
    return (
      <div className="page">
        <h1>Markets</h1>
        <p className="muted">Turn on Market watcher or Deriv in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Markets</h1>
      <p className="muted">Price alerts for NSE/BSE stocks, crypto, and forex. Stock quotes that the browser cannot fetch are refreshed by GitHub Actions.</p>
      {settings.connectors.markets && (
        <section className="card">
          <h2>Watchlist</h2>
          <div className="row-actions">
            <select value={kind} onChange={(e) => setKind(e.target.value as MarketKind)}>
              <option value="stock">Stock</option>
              <option value="crypto">Crypto</option>
              <option value="forex">Forex</option>
            </select>
            {kind === "stock" && (
              <select value={exchange} onChange={(e) => setExchange(e.target.value as "NSE" | "BSE")}>
                <option value="NSE">NSE</option>
                <option value="BSE">BSE</option>
              </select>
            )}
            <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder={kind === "crypto" ? "bitcoin" : kind === "forex" ? "USD/INR" : "RELIANCE"} />
            <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Alert level" />
            <input value={move} onChange={(e) => setMove(e.target.value)} placeholder="Move %" />
            <button
              className="primary"
              onClick={() => {
                if (!symbol.trim()) return;
                const resolved = kind === "stock" ? yahooSymbol(symbol, exchange) : symbol.trim();
                const watch: MarketWatch = {
                  id: uid("mkt"),
                  kind,
                  symbol: resolved,
                  label: kind === "stock" ? `${symbol.toUpperCase()} ${exchange}` : resolved,
                  target: target ? Number(target) : undefined,
                  movePercent: Number(move) || 0,
                  history: [],
                  enabled: true,
                };
                const next = [watch, ...watches];
                commit(next);
                setSymbol("");
                setTarget("");
                void refreshOne(watch)
                  .then((fresh) => commit(next.map((item) => (item.id === fresh.id ? fresh : item))))
                  .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
              }}
            >
              Add
            </button>
            <button onClick={() => void refreshAll()}>Refresh</button>
          </div>
          {watches.map((watch) => (
            <div key={watch.id} className="watch-row">
              <div>
                <strong>{watch.label}</strong>
                <div className="muted">{watch.lastPrice != null ? watch.lastPrice.toLocaleString("en-IN") : "Waiting for a price"}</div>
              </div>
              <MiniChart values={watch.history.map((p) => p.price)} />
              <button onClick={() => commit(watches.map((w) => (w.id === watch.id ? { ...w, enabled: !w.enabled } : w)))}>{watch.enabled ? "On" : "Off"}</button>
              <button onClick={() => commit(watches.filter((w) => w.id !== watch.id))}>Delete</button>
            </div>
          ))}
        </section>
      )}
      {settings.connectors.deriv && (
        <section className="card">
          <h2>Deriv</h2>
          <p className="hint">{DERIV_RISK}</p>
          <button
            className="primary"
            onClick={() =>
              derivSnapshot(settings)
                .then(setDeriv)
                .catch((err) => setStatus(err instanceof Error ? err.message : String(err)))
            }
          >
            Refresh Deriv
          </button>
          {deriv && (
            <>
              <p>
                {deriv.loginid}: {deriv.balance} {deriv.currency}
              </p>
              <h3>Open contracts</h3>
              {deriv.contracts.map((c) => (
                <p key={c.contract_id}>
                  {c.contract_id} {c.contract_type} {c.underlying_symbol} buy {c.buy_price}
                </p>
              ))}
              {!deriv.contracts.length && <p className="hint">No open contracts.</p>}
              <h3>Profit table</h3>
              {deriv.profit.map((row, i) => (
                <p key={row.contract_id || i}>
                  {row.shortcode || row.contract_id}: buy {row.buy_price} sell {row.sell_price}
                </p>
              ))}
            </>
          )}
        </section>
      )}
      <p className="hint">{status}</p>
    </div>
  );
}
