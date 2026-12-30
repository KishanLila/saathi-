import { ChallengeError, openCheckedPage } from "./challenge.mjs";
import { notify } from "./notify.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

export function validPnr(pnr) {
  return /^\d{10}$/.test(String(pnr || "").trim());
}

export function journeyPassed(journeyDate, now = new Date()) {
  if (!journeyDate) return false;
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return journeyDate < today;
}

export function isConfirmed(status) {
  return /\bCNF\b|confirmed|chart prepared/i.test(status || "") && !/not confirmed|wait/i.test(status || "");
}

export function parsePnrText(text) {
  const blob = String(text || "").replace(/\s+/g, " ");
  const train = blob.match(/Train Number[:\s]+(\d{4,5})/i)?.[1] || blob.match(/\b(\d{5})\b/)?.[1] || "";
  const name = blob.match(/Train Name[:\s]+([A-Z0-9 \-]{3,40})/i)?.[1]?.trim() || "";
  const current = blob.match(/Current Status[:\s]+([A-Z0-9\/,\- ]{2,40})/i)?.[1]?.trim() || "";
  const chart = blob.match(/Charting Status[:\s]+([A-Z ]{3,30})/i)?.[1]?.trim() || "";
  const status = [current, chart, /\bWL\s*\d+/i.exec(blob)?.[0], /\bRAC\s*\d+/i.exec(blob)?.[0], /\bCNF\b/i.exec(blob)?.[0]]
    .filter(Boolean)
    .join(" · ");
  return { trainNumber: train, trainName: name, status: status || blob.slice(0, 240) };
}

async function readOfficialPage(url, fill) {
  if (process.env.CONNECTOR_MOCK === "1" || process.env.WORKER_MOCK_AI === "1") {
    return { text: "Train Number 12951 Train Name RAJDHANI Current Status CNF Charting Status Chart Prepared", url };
  }
  const page = await openCheckedPage(url, { fillTracking: fill });
  try {
    const text = await page.innerText("body").catch(() => "");
    return { text, url: page.url() };
  } finally {
    await page.context().browser()?.close().catch(() => {});
  }
}

export async function checkJourneys() {
  const file = await readJson("routines/journeys.json", { journeys: [] });
  const alerts = [];
  for (const journey of file.journeys || []) {
    if (journey.active === false) continue;
    if (journeyPassed(journey.journeyDate)) {
      journey.active = false;
      journey.status = journey.status || "Journey date passed";
      continue;
    }
    try {
      if (validPnr(journey.pnr)) {
        const page = await readOfficialPage("https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html?locale=en", journey.pnr);
        const parsed = parsePnrText(page.text);
        journey.trainNumber = parsed.trainNumber || journey.trainNumber;
        journey.trainName = parsed.trainName || journey.trainName;
        const nextStatus = parsed.status || journey.status;
        if (isConfirmed(nextStatus) && !isConfirmed(journey.status) && !journey.alertedConfirm) {
          journey.alertedConfirm = true;
          const text = `PNR ${journey.pnr} is now ${nextStatus}.`;
          alerts.push(text);
          await notify("PNR update", text);
        }
        if (/chart prepared/i.test(nextStatus) && !journey.alertedChart) {
          journey.alertedChart = true;
          const text = `Chart prepared for PNR ${journey.pnr}.`;
          alerts.push(text);
          await notify("Chart prepared", text);
        }
        journey.status = nextStatus;
      }
      if (journey.trainNumber) {
        const running = await readOfficialPage(
          `https://enquiry.indianrail.gov.in/mntes/q?opt=TrainRunning&subOpt=ShowRunC&trainNo=${encodeURIComponent(journey.trainNumber)}`,
        );
        journey.runningStatus = running.text.slice(0, 400);
      }
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      if (journey.journeyDate === today && !journey.alertedDepart) {
        journey.alertedDepart = true;
        const text = `Journey today: PNR ${journey.pnr || ""} train ${journey.trainNumber || ""}.`;
        alerts.push(text);
        await notify("Train departure", text);
      }
      journey.lastCheckedAt = nowIso();
      journey.lastError = "";
    } catch (err) {
      if (err?.name === "ChallengeError" || err instanceof ChallengeError) {
        journey.lastError = "Waiting for you to complete a security check.";
        await writeJson("routines/journeys.json", file);
        throw err;
      }
      journey.lastError = err instanceof Error ? err.message : String(err);
    }
  }
  await writeJson("routines/journeys.json", file);
  return { journeys: file.journeys || [], alerts };
}
