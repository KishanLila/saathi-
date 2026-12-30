import { notify } from "./notify.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

export function parseYahooChart(symbol, json) {
  const result = json?.chart?.result?.[0];
  const closes = (result?.indicators?.quote?.[0]?.close || []).filter((n) => typeof n === "number");
  const price = result?.meta?.regularMarketPrice || closes[closes.length - 1];
  if (!price) throw new Error(`No price for ${symbol}`);
  return { symbol, price, currency: result?.meta?.currency || "INR", history: closes, source: "Yahoo Finance" };
}

export function marketAlert(watch, price) {
  if (watch.target && watch.lastPrice != null) {
    const crossedUp = watch.lastPrice < watch.target && price >= watch.target;
    const crossedDown = watch.lastPrice > watch.target && price <= watch.target;
    if (crossedUp || crossedDown) return `${watch.label} crossed ${watch.target}. Now ${price}.`;
  }
  if (watch.lastPrice && watch.movePercent > 0) {
    const move = Math.abs(((price - watch.lastPrice) / watch.lastPrice) * 100);
    if (move >= watch.movePercent) return `${watch.label} moved ${move.toFixed(1)}% to ${price}.`;
  }
  return null;
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${url} failed (${res.status})`);
  return res.json();
}

export async function fetchQuote(watch) {
  if (process.env.CONNECTOR_MOCK === "1" || process.env.WORKER_MOCK_AI === "1") {
    return { symbol: watch.symbol, price: 101, currency: "INR", history: [100, 101], source: "mock" };
  }
  if (watch.kind === "crypto") {
    const json = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(watch.symbol)}&vs_currencies=inr`);
    const price = json?.[watch.symbol]?.inr;
    if (!price) throw new Error(`No crypto price for ${watch.symbol}`);
    return { symbol: watch.symbol, price, currency: "INR", history: [price], source: "CoinGecko" };
  }
  if (watch.kind === "forex") {
    const [from, to] = String(watch.symbol).toUpperCase().split(/[\/_-]/);
    const json = await fetchJson(`https://api.frankfurter.dev/v1/latest?from=${encodeURIComponent(from || "USD")}&to=${encodeURIComponent(to || "INR")}`);
    const price = json?.rates?.[to || "INR"];
    if (!price) throw new Error(`No forex rate for ${watch.symbol}`);
    return { symbol: watch.symbol, price, currency: to || "INR", history: [price], source: "Frankfurter" };
  }
  const json = await fetchJson(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(watch.symbol)}?interval=1d&range=1mo`, {
    "User-Agent": "Mozilla/5.0 SaathiMarketWatch",
  });
  return parseYahooChart(watch.symbol, json);
}

export async function checkMarkets() {
  const file = await readJson("routines/markets.json", { watches: [] });
  const alerts = [];
  for (const watch of file.watches || []) {
    if (watch.enabled === false) continue;
    try {
      const quote = await fetchQuote(watch);
      watch.history = [...(watch.history || []), { at: nowIso(), price: quote.price }].slice(-40);
      const alert = marketAlert(watch, quote.price);
      watch.lastPrice = quote.price;
      watch.lastCheckedAt = nowIso();
      watch.lastError = "";
      if (alert) {
        alerts.push(alert);
        await notify("Market alert", alert);
      }
    } catch (err) {
      watch.lastError = err instanceof Error ? err.message : String(err);
    }
  }
  await writeJson("routines/markets.json", file);
  return { watches: file.watches || [], alerts };
}
