export type MarketKind = "stock" | "crypto" | "forex";

export interface MarketWatch {
  id: string;
  kind: MarketKind;
  symbol: string;
  label: string;
  target?: number;
  movePercent: number;
  lastPrice?: number;
  history: { at: string; price: number }[];
  enabled: boolean;
}

export interface Quote {
  symbol: string;
  price: number;
  currency: string;
  history: number[];
  source: string;
}

const KEY = "lumen.markets.v1";

export function loadMarketWatches(): MarketWatch[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as MarketWatch[];
  } catch {
    return [];
  }
}

export function saveMarketWatches(watches: MarketWatch[]): void {
  localStorage.setItem(KEY, JSON.stringify(watches));
}

export function yahooSymbol(symbol: string, exchange: "NSE" | "BSE" = "NSE"): string {
  const clean = symbol.trim().toUpperCase().replace(/\.(NS|BO)$/i, "");
  return exchange === "BSE" ? `${clean}.BO` : `${clean}.NS`;
}

export async function fetchCrypto(id: string): Promise<Quote> {
  const coin = id.trim().toLowerCase();
  const simple = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin)}&vs_currencies=inr`);
  if (!simple.ok) throw new Error(`CoinGecko ${simple.status}`);
  const spot = (await simple.json()) as Record<string, { inr?: number }>;
  const price = spot[coin]?.inr;
  if (!price) throw new Error("No crypto price");
  let history = [price];
  try {
    const chart = await fetch(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(coin)}/market_chart?vs_currency=inr&days=7`);
    if (chart.ok) {
      const json = (await chart.json()) as { prices?: [number, number][] };
      const points = (json.prices || []).map((p) => p[1]).filter((n) => Number.isFinite(n));
      if (points.length) history = points;
    }
  } catch {
    /* keep the spot price */
  }
  return { symbol: coin, price, currency: "INR", history, source: "CoinGecko" };
}

export async function fetchForex(pair: string): Promise<Quote> {
  const [from, to] = pair.toUpperCase().split(/[\/_-]/);
  const res = await fetch(`https://api.frankfurter.dev/v1/latest?from=${encodeURIComponent(from || "USD")}&to=${encodeURIComponent(to || "INR")}`);
  if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
  const json = (await res.json()) as { rates?: Record<string, number> };
  const price = json.rates?.[to || "INR"];
  if (!price) throw new Error("No forex rate");
  return { symbol: `${from}/${to}`, price, currency: to || "INR", history: [price], source: "Frankfurter" };
}

export async function fetchStockFromBrowser(symbol: string): Promise<Quote> {
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1mo`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Stock quotes from NSE/BSE need the GitHub Actions checker, because the free quote source blocks browser calls.");
  return parseYahooChart(symbol, await res.json());
}

export function parseYahooChart(symbol: string, json: unknown): Quote {
  const result = (json as { chart?: { result?: { meta?: { currency?: string; regularMarketPrice?: number }; indicators?: { quote?: { close?: (number | null)[] }[] } }[] } }).chart?.result?.[0];
  const closes = (result?.indicators?.quote?.[0]?.close || []).filter((n): n is number => typeof n === "number");
  const price = result?.meta?.regularMarketPrice || closes[closes.length - 1];
  if (!price) throw new Error(`No price for ${symbol}`);
  return { symbol, price, currency: result?.meta?.currency || "INR", history: closes, source: "Yahoo Finance" };
}

export function marketAlert(watch: MarketWatch, price: number): string | null {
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
