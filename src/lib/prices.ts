export interface PricePoint {
  at: string;
  price: number;
}

export interface PriceWatch {
  id: string;
  url: string;
  title: string;
  targetPrice?: number;
  dropPercent: number;
  enabled: boolean;
  lastPrice?: number;
  history: PricePoint[];
  createdAt: string;
}

const PRICES_KEY = "lumen.prices.v1";

export function loadPriceWatches(): PriceWatch[] {
  try {
    return JSON.parse(localStorage.getItem(PRICES_KEY) || "[]") as PriceWatch[];
  } catch {
    return [];
  }
}

export function savePriceWatches(watches: PriceWatch[]): void {
  localStorage.setItem(PRICES_KEY, JSON.stringify(watches));
}

export function parsePrice(text: string): number | null {
  const cleaned = text.replace(/\s+/g, " ");
  const match =
    cleaned.match(/₹\s*([0-9][0-9,]*(?:\.\d{1,2})?)/) ||
    cleaned.match(/(?:rs\.?|inr)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) ||
    cleaned.match(/"price"\s*:\s*"?(?:INR)?\s*([0-9]+(?:\.\d{1,2})?)/i);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function shouldAlert(watch: PriceWatch, price: number): string | null {
  if (watch.targetPrice && price <= watch.targetPrice) return `Price ₹${price} is at or below your target ₹${watch.targetPrice}.`;
  if (watch.lastPrice && watch.dropPercent > 0) {
    const drop = ((watch.lastPrice - price) / watch.lastPrice) * 100;
    if (drop >= watch.dropPercent) return `Price dropped ${drop.toFixed(1)}% to ₹${price}.`;
  }
  return null;
}

export function shopName(url: string): string {
  if (/amazon\./i.test(url)) return "Amazon";
  if (/flipkart\./i.test(url)) return "Flipkart";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Shop";
  }
}
