const CARRIERS = [
  { id: "indiapost", label: "India Post", shiptrack: "indiapost", test: (n) => /^[A-Z]{2}\d{9}IN$/.test(n) },
  { id: "ups", label: "UPS", test: (n) => /^1Z[A-Z0-9]{16}$/.test(n) },
  { id: "amazon", label: "Amazon Shipping", shiptrack: "amazon", test: (n) => /^(TBA|AMZ)[A-Z0-9]+$/.test(n) },
  { id: "ekart", label: "Ekart", shiptrack: "ekart", test: (n) => /^(FMPC|DSPC|SHCP)[A-Z0-9]+$/.test(n) },
  { id: "shadowfax", label: "Shadowfax", test: (n) => /^(SF|SFX)[A-Z0-9]+$/.test(n) },
  { id: "ecom", label: "Ecom Express", test: (n) => /^(ECOM|EX)\w+$/.test(n) },
  { id: "delhivery", label: "Delhivery", shiptrack: "delhivery", test: (n) => /^DL\d+$/.test(n) },
  { id: "bluedart", label: "Blue Dart", shiptrack: "bluedart", test: (n) => /^BD\d+$/.test(n) },
  { id: "dtdc", label: "DTDC", shiptrack: "dtdc", test: (n) => /^(DTDC\w+|[VXZ]\d{7,11}|D\d{7,12})$/.test(n) },
  { id: "xpressbees", label: "Xpressbees", test: (n) => /^(XB|XP)\d+$/.test(n) },
  { id: "dhl", label: "DHL", test: (n) => /^(JJD|JD)\d+$/.test(n) },
  { id: "valmo", label: "Valmo", test: (n) => /^VLR?\d{8,}$/.test(n) },
  { id: "fedex", label: "FedEx", test: (n) => /^\d{12}$|^\d{15}$/.test(n) },
  { id: "delhivery", label: "Delhivery", shiptrack: "delhivery", test: (n) => /^\d{12,14}$/.test(n) },
  { id: "bluedart", label: "Blue Dart", shiptrack: "bluedart", test: (n) => /^\d{8,11}$/.test(n) },
  { id: "dhl", label: "DHL", test: (n) => /^\d{10}$/.test(n) },
];

const SHIPTRACK = new Set(["bluedart", "delhivery", "dtdc", "indiapost", "ekart", "amazon", "shiprocket"]);

const PAGE = {
  indiapost: (n) => `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx`,
  delhivery: (n) => `https://www.delhivery.com/track/package/${encodeURIComponent(n)}`,
  bluedart: (n) => `https://www.bluedart.com/tracking`,
  dtdc: (n) => `https://www.dtdc.in/tracking.asp`,
  ekart: (n) => `https://ekartlogistics.com/shipmenttrack/${encodeURIComponent(n)}`,
  xpressbees: (n) => `https://www.xpressbees.com/track`,
  shadowfax: (n) => `https://tracker.shadowfax.in/#/track`,
  ecom: (n) => `https://ecomexpress.in/tracking/?awb_field=${encodeURIComponent(n)}`,
  amazon: (n) => `https://track.amazon.in/tracking/${encodeURIComponent(n)}`,
  fedex: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`,
  ups: (n) => `https://www.ups.com/track?tracknum=${encodeURIComponent(n)}`,
  dhl: (n) => `https://www.dhl.com/in-en/home/tracking.html?tracking-id=${encodeURIComponent(n)}`,
};

export function normalizeTracking(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function detectCarrier(trackingNumber, hint = "") {
  const n = normalizeTracking(trackingNumber);
  const hinted = String(hint || "").toLowerCase();
  const alias = {
    "india post": "indiapost",
    indiapost: "indiapost",
    delhivery: "delhivery",
    "blue dart": "bluedart",
    bluedart: "bluedart",
    dtdc: "dtdc",
    ekart: "ekart",
    xpressbees: "xpressbees",
    "xpress bees": "xpressbees",
    shadowfax: "shadowfax",
    "ecom express": "ecom",
    ecom: "ecom",
    amazon: "amazon",
    fedex: "fedex",
    ups: "ups",
    dhl: "dhl",
    valmo: "valmo",
  };
  if (alias[hinted]) {
    const found = CARRIERS.find((c) => c.id === alias[hinted]);
    return { id: alias[hinted], label: found?.label || hint, trackingNumber: n };
  }
  for (const carrier of CARRIERS) {
    if (carrier.test(n)) return { id: carrier.id, label: carrier.label, trackingNumber: n, shiptrack: carrier.shiptrack };
  }
  return { id: "unknown", label: "Unknown carrier", trackingNumber: n };
}

const LABELLED =
  /(?:tracking\s*(?:id|number|no\.?|#)?|awb\s*(?:no\.?|number)?|waybill(?:\s*no\.?)?|consignment\s*(?:no\.?|number)?|shipment\s*(?:id|no\.?))\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{6,24})/gi;

export function extractShipments(text, meta = {}) {
  const blob = `${meta.from || ""} ${meta.subject || ""} ${text || ""}`;
  const lower = blob.toLowerCase();
  const market =
    /amazon/.test(lower) ? "Amazon" :
    /flipkart/.test(lower) ? "Flipkart" :
    /meesho/.test(lower) ? "Meesho" :
    /myntra/.test(lower) ? "Myntra" :
    /ajio/.test(lower) ? "AJIO" :
    "";
  const found = [];
  const seen = new Set();
  const consider = (raw) => {
    const n = normalizeTracking(raw);
    if (n.length < 8 || seen.has(n)) return;
    if (/^\d{6}$/.test(n)) return;
    seen.add(n);
    const carrier = detectCarrier(n);
    found.push({
      trackingNumber: n,
      carrier: carrier.id,
      carrierLabel: carrier.label,
      title: market ? `${market} shipment` : "Shipment from mail",
      source: "gmail",
    });
  };
  for (const match of blob.matchAll(LABELLED)) consider(match[1]);
  for (const match of blob.toUpperCase().matchAll(/\b([A-Z]{2}\d{9}IN|1Z[A-Z0-9]{16}|TBA[A-Z0-9]{8,}|FMPC[A-Z0-9]+|DL\d{8,}|BD\d{8,}|SF[A-Z0-9]{8,})\b/g)) {
    consider(match[1]);
  }
  if (market) {
    for (const match of blob.matchAll(/\b(\d{10,15})\b/g)) consider(match[1]);
  }
  return found;
}

export function isDelivered(status, text = "") {
  const value = `${status || ""} ${text || ""}`.toLowerCase();
  return /\bdelivered\b/.test(value) && !/out for delivery|undelivered|not delivered/.test(value);
}

export async function trackParcel(trackingNumber, carrierHint = "") {
  if (process.env.PARCEL_MOCK === "1" || process.env.WORKER_MOCK_AI === "1") {
    const carrier = detectCarrier(trackingNumber, carrierHint);
    return {
      carrier: carrier.id,
      carrierLabel: carrier.label,
      trackingNumber: carrier.trackingNumber,
      status: "in_transit",
      statusText: "Mock parcel is in transit",
      timeline: [{ at: new Date().toISOString(), status: "in_transit", detail: "Mock scan: departed hub" }],
      source: "mock",
    };
  }
  const carrier = detectCarrier(trackingNumber, carrierHint);
  const errors = [];
  if (process.env.AFTERSHIP_API_KEY) {
    try {
      return await trackAfterShip(carrier);
    } catch (err) {
      errors.push(`AfterShip: ${err.message || err}`);
    }
  }
  if (process.env.SEVENTEENTRACK_API_KEY) {
    try {
      return await track17(carrier);
    } catch (err) {
      errors.push(`17TRACK: ${err.message || err}`);
    }
  }
  if (carrier.shiptrack || SHIPTRACK.has(carrier.id)) {
    try {
      return await trackShipTrack(carrier);
    } catch (err) {
      errors.push(`ShipTrack: ${err.message || err}`);
    }
  }
  try {
    return await trackWhereIsMyOrder(carrier);
  } catch (err) {
    errors.push(`WhereIsMyOrder: ${err.message || err}`);
  }
  try {
    return await trackWithBrowser(carrier);
  } catch (err) {
    if (err?.challenge) throw err;
    errors.push(`Browser: ${err.message || err}`);
  }
  throw new Error(errors.join(" | ") || "Could not track that parcel.");
}

async function trackShipTrack(carrier) {
  const id = carrier.shiptrack || carrier.id;
  const res = await fetch(`https://shiptrack.aswincloud.com/api/track/${id}/${encodeURIComponent(carrier.trackingNumber)}`);
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(json.message || json.error || `HTTP ${res.status}`);
  return {
    carrier: carrier.id,
    carrierLabel: carrier.label,
    trackingNumber: carrier.trackingNumber,
    status: json.status || "unknown",
    statusText: json.events?.at(-1)?.description || json.status || "Updated",
    timeline: (json.events || []).map((e) => ({
      at: e.timestamp || "",
      status: e.status || "",
      detail: [e.description, e.location].filter(Boolean).join(" · "),
    })),
    source: "shiptrack",
  };
}

async function trackWhereIsMyOrder(carrier) {
  const url = new URL("https://whereismyorder.org/api/track");
  url.searchParams.set("awb_number", carrier.trackingNumber);
  if (carrier.id !== "unknown") url.searchParams.set("courier", carrier.id === "ecom" ? "ecom_express" : carrier.id);
  const res = await fetch(url, { headers: { "User-Agent": "SaathiParcelCheck/1.0" } });
  const json = await res.json();
  if (!json.success) throw new Error(json.message || json.error || "No tracking data");
  const events = json.events || json.timeline || json.data?.events || [];
  const status = json.status || json.data?.status || events.at(-1)?.status || "updated";
  return {
    carrier: json.courierCode || carrier.id,
    carrierLabel: json.courierName || carrier.label,
    trackingNumber: carrier.trackingNumber,
    status,
    statusText: json.statusText || json.message || String(status),
    timeline: events.map((e) => ({
      at: e.time || e.timestamp || e.date || "",
      status: e.status || "",
      detail: e.detail || e.description || e.location || "",
    })),
    source: "whereismyorder",
  };
}

async function trackAfterShip(carrier) {
  const slug = carrier.id === "unknown" ? "" : carrier.id === "bluedart" ? "bluedart" : carrier.id;
  const path = slug
    ? `https://api.aftership.com/tracking/2024-10/trackings/${slug}/${encodeURIComponent(carrier.trackingNumber)}`
    : `https://api.aftership.com/tracking/2024-10/trackings?keyword=${encodeURIComponent(carrier.trackingNumber)}`;
  const res = await fetch(path, { headers: { "as-api-key": process.env.AFTERSHIP_API_KEY } });
  const json = await res.json();
  if (!res.ok) throw new Error(json.meta?.message || `HTTP ${res.status}`);
  const tracking = json.data?.tracking || json.data?.trackings?.[0];
  if (!tracking) throw new Error("AfterShip returned no tracking");
  return {
    carrier: tracking.slug || carrier.id,
    carrierLabel: tracking.slug || carrier.label,
    trackingNumber: carrier.trackingNumber,
    status: tracking.tag || tracking.subtag || "updated",
    statusText: tracking.subtag_message || tracking.tag || "Updated",
    timeline: (tracking.checkpoints || []).map((c) => ({
      at: c.checkpoint_time || "",
      status: c.tag || "",
      detail: [c.message, c.location].filter(Boolean).join(" · "),
    })),
    source: "aftership",
  };
}

async function track17(carrier) {
  const headers = { "Content-Type": "application/json", "17token": process.env.SEVENTEENTRACK_API_KEY };
  await fetch("https://api.17track.net/track/v2.2/register", {
    method: "POST",
    headers,
    body: JSON.stringify([{ number: carrier.trackingNumber }]),
  });
  const res = await fetch("https://api.17track.net/track/v2.2/gettrackinfo", {
    method: "POST",
    headers,
    body: JSON.stringify([{ number: carrier.trackingNumber }]),
  });
  const json = await res.json();
  const item = json.data?.accepted?.[0];
  if (!item) throw new Error(json.data?.rejected?.[0]?.error?.message || "17TRACK returned no tracking");
  const track = item.track_info || {};
  const events = track.tracking?.providers?.[0]?.events || [];
  return {
    carrier: carrier.id,
    carrierLabel: carrier.label,
    trackingNumber: carrier.trackingNumber,
    status: track.latest_status?.status || "updated",
    statusText: track.latest_event?.description || track.latest_status?.status || "Updated",
    timeline: events.map((e) => ({
      at: e.time_iso || e.time_utc || "",
      status: e.stage || "",
      detail: [e.description, e.location].filter(Boolean).join(" · "),
    })),
    source: "17track",
  };
}

async function trackWithBrowser(carrier) {
  const { openCheckedPage } = await import("./challenge.mjs");
  const url = (PAGE[carrier.id] || ((n) => `https://www.google.com/search?q=${encodeURIComponent(n + " tracking")}`))(carrier.trackingNumber);
  const page = await openCheckedPage(url, { fillTracking: carrier.trackingNumber });
  try {
    const text = (await page.innerText("body")).replace(/\s+/g, " ").slice(0, 4000);
    const delivered = isDelivered(text);
    return {
      carrier: carrier.id,
      carrierLabel: carrier.label,
      trackingNumber: carrier.trackingNumber,
      status: delivered ? "delivered" : "updated",
      statusText: text.slice(0, 280),
      timeline: [{ at: new Date().toISOString(), status: delivered ? "delivered" : "updated", detail: text.slice(0, 400) }],
      source: "browser",
    };
  } finally {
    await page.context().browser()?.close();
  }
}

export function parcelWatchSuggestion(parcel) {
  return {
    id: `sug_parcel_${parcel.id}`,
    kind: "parcel_watch",
    title: `Check ${parcel.carrierLabel} ${parcel.trackingNumber} every 3 hours until delivered`,
    parcelId: parcel.id,
    routine: {
      name: `Watch parcel ${parcel.trackingNumber}`,
      prompt: `Check parcel ${parcel.trackingNumber} (${parcel.carrierLabel}) and report any status change. Stop after it is delivered.`,
      enabled: true,
      schedule: { type: "interval", everyHours: 3 },
      kind: "parcels",
      notify: true,
      useConnectors: true,
    },
  };
}

export function generalSuggestions({ mailEnabled, hasParcelRoutine, parcelCount }) {
  const items = [];
  if (!mailEnabled) {
    items.push({
      id: "sug_mail_daily",
      kind: "mail_daily",
      title: "Send a daily mail summary at 8:00 IST",
      routine: {
        name: "Daily mail summary",
        prompt: "Summarise important unread email. Do not send any reply.",
        enabled: true,
        schedule: { type: "daily", time: "08:00" },
        kind: "mail",
        notify: true,
        useConnectors: true,
      },
    });
  }
  if (parcelCount > 0 && !hasParcelRoutine) {
    items.push({
      id: "sug_parcels_all",
      kind: "parcel_watch",
      title: "Check every active parcel every 3 hours until delivered",
      routine: {
        name: "Parcel status checks",
        prompt: "Check all active parcels and report status changes. Stop watching a parcel after delivery.",
        enabled: true,
        schedule: { type: "interval", everyHours: 3 },
        kind: "parcels",
        notify: true,
        useConnectors: true,
      },
    });
  }
  return items;
}
