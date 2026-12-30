import { ChallengeError, openCheckedPage } from "./challenge.mjs";
import { notify } from "./notify.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

export function parsePrice(text) {
  const cleaned = String(text || "").replace(/\s+/g, " ");
  const match =
    cleaned.match(/₹\s*([0-9][0-9,]*(?:\.\d{1,2})?)/) ||
    cleaned.match(/(?:rs\.?|inr)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) ||
    cleaned.match(/"price"\s*:\s*"?(?:INR)?\s*([0-9]+(?:\.\d{1,2})?)/i);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function shouldAlert(watch, price) {
  if (watch.targetPrice && price <= watch.targetPrice) return `Price ₹${price} is at or below your target ₹${watch.targetPrice}.`;
  if (watch.lastPrice && watch.dropPercent > 0) {
    const drop = ((watch.lastPrice - price) / watch.lastPrice) * 100;
    if (drop >= watch.dropPercent) return `Price dropped ${drop.toFixed(1)}% to ₹${price}.`;
  }
  return null;
}

async function readPrice(url) {
  if (process.env.CONNECTOR_MOCK === "1" || process.env.WORKER_MOCK_AI === "1") {
    return { price: 999, title: "Mock product", text: "₹999" };
  }
  const page = await openCheckedPage(url, {});
  try {
    const text = await page.innerText("body").catch(() => "");
    const html = await page.content().catch(() => "");
    const title = await page.title().catch(() => url);
    const price = parsePrice(`${text}\n${html}`);
    return { price, title, text: text.slice(0, 500) };
  } finally {
    await page.context().browser()?.close().catch(() => {});
  }
}

export async function checkPrices() {
  const file = await readJson("routines/prices.json", { watches: [] });
  const alerts = [];
  for (const watch of file.watches || []) {
    if (watch.enabled === false) continue;
    try {
      const found = await readPrice(watch.url);
      if (!found.price) continue;
      watch.title = found.title || watch.title;
      watch.history = [...(watch.history || []), { at: nowIso(), price: found.price }].slice(-40);
      const alert = shouldAlert(watch, found.price);
      watch.lastPrice = found.price;
      watch.lastCheckedAt = nowIso();
      if (alert) {
        alerts.push(`${watch.title}: ${alert}`);
        await notify("Price drop", `${watch.title}\n${alert}\n${watch.url}`);
      }
    } catch (err) {
      if (err?.name === "ChallengeError" || err instanceof ChallengeError) {
        watch.lastError = "Waiting for you to complete a security check.";
        throw err;
      }
      watch.lastError = err instanceof Error ? err.message : String(err);
    }
  }
  await writeJson("routines/prices.json", file);
  return { watches: file.watches || [], alerts };
}
