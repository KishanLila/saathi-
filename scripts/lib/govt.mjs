import { ChallengeError, openCheckedPage } from "./challenge.mjs";
import { notify } from "./notify.mjs";
import { nowIso, readJson, writeJson } from "./io.mjs";

export const STATUS_PAGES = {
  aadhaar: "https://myaadhaar.uidai.gov.in/CheckAadhaarStatus",
  pan: "https://www.incometax.gov.in/iec/foportal/",
  passport: "https://www.passportindia.gov.in/psp/trackApplicationService",
  dl: "https://parivahan.gov.in/parivahan/",
  voter: "https://voters.eci.gov.in/",
  ration: "https://nfsa.gov.in/",
  gst: "https://www.gst.gov.in/",
  itr: "https://www.incometax.gov.in/",
};

export function isOfficialGovHost(url) {
  try {
    const host = new URL(url).hostname;
    return host === "gov.in" || host.endsWith(".gov.in") || host.endsWith(".nic.in");
  } catch {
    return false;
  }
}

export async function checkGovtApplications() {
  const file = await readJson("routines/govt.json", { applications: [] });
  const alerts = [];
  for (const app of file.applications || []) {
    const url = STATUS_PAGES[app.service] || app.url;
    if (!url || !isOfficialGovHost(url)) {
      app.lastError = "Only official .gov.in or .nic.in status pages are checked.";
      continue;
    }
    try {
      if (process.env.CONNECTOR_MOCK === "1" || process.env.WORKER_MOCK_AI === "1") {
        app.status = `Mock status for ${app.reference}`;
      } else {
        const page = await openCheckedPage(url, { fillTracking: app.reference });
        try {
          const text = await page.innerText("body").catch(() => "");
          app.status = text.replace(/\s+/g, " ").slice(0, 280) || app.status;
        } finally {
          await page.context().browser()?.close().catch(() => {});
        }
      }
      app.lastCheckedAt = nowIso();
      app.lastError = "";
      if (app.status && app.status !== app.lastAlerted) {
        app.lastAlerted = app.status;
        const text = `${app.service} ${app.reference}: ${app.status}`;
        alerts.push(text);
        await notify("Government application", text);
      }
    } catch (err) {
      if (err?.name === "ChallengeError" || err instanceof ChallengeError) {
        app.lastError = "Waiting for you to complete a CAPTCHA or OTP.";
        await writeJson("routines/govt.json", file);
        throw err;
      }
      app.lastError = err instanceof Error ? err.message : String(err);
    }
  }
  await writeJson("routines/govt.json", file);
  return { applications: file.applications || [], alerts };
}
