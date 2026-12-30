export interface CarrierGuess {
  id: string;
  label: string;
  trackingNumber: string;
}

export interface ParcelEvent {
  at: string;
  status: string;
  detail: string;
}

export interface ParcelRecord {
  id: string;
  trackingNumber: string;
  carrier: string;
  carrierLabel: string;
  title: string;
  source: "manual" | "gmail" | "chat";
  status: string;
  statusText: string;
  timeline: ParcelEvent[];
  lastCheckedAt?: string;
  delivered?: boolean;
  createdAt: string;
  suggestedRoutine?: boolean;
}

export interface ParcelsFile {
  parcels: ParcelRecord[];
}

export interface Suggestion {
  id: string;
  kind: string;
  title: string;
  parcelId?: string;
  routine: {
    name: string;
    prompt: string;
    enabled: boolean;
    schedule: { type: "interval"; everyHours: number } | { type: "daily"; time: string };
    kind?: string;
    notify: boolean;
    useConnectors: boolean;
  };
}

const CARRIERS: { id: string; label: string; test: (n: string) => boolean }[] = [
  { id: "indiapost", label: "India Post", test: (n) => /^[A-Z]{2}\d{9}IN$/.test(n) },
  { id: "ups", label: "UPS", test: (n) => /^1Z[A-Z0-9]{16}$/.test(n) },
  { id: "amazon", label: "Amazon Shipping", test: (n) => /^(TBA|AMZ)[A-Z0-9]+$/.test(n) },
  { id: "ekart", label: "Ekart", test: (n) => /^(FMPC|DSPC|SHCP)[A-Z0-9]+$/.test(n) },
  { id: "shadowfax", label: "Shadowfax", test: (n) => /^(SF|SFX)[A-Z0-9]+$/.test(n) },
  { id: "ecom", label: "Ecom Express", test: (n) => /^(ECOM|EX)\w+$/.test(n) },
  { id: "delhivery", label: "Delhivery", test: (n) => /^DL\d+$/.test(n) },
  { id: "bluedart", label: "Blue Dart", test: (n) => /^BD\d+$/.test(n) },
  { id: "dtdc", label: "DTDC", test: (n) => /^(DTDC\w+|[VXZ]\d{7,11}|D\d{7,12})$/.test(n) },
  { id: "xpressbees", label: "Xpressbees", test: (n) => /^(XB|XP)\d+$/.test(n) },
  { id: "dhl", label: "DHL", test: (n) => /^(JJD|JD)\d+$/.test(n) },
  { id: "valmo", label: "Valmo", test: (n) => /^VLR?\d{8,}$/.test(n) },
  { id: "fedex", label: "FedEx", test: (n) => /^\d{12}$|^\d{15}$/.test(n) },
  { id: "delhivery", label: "Delhivery", test: (n) => /^\d{12,14}$/.test(n) },
  { id: "bluedart", label: "Blue Dart", test: (n) => /^\d{8,11}$/.test(n) },
  { id: "dhl", label: "DHL", test: (n) => /^\d{10}$/.test(n) },
];

export function normalizeTracking(value: string): string {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function detectCarrier(trackingNumber: string, hint = ""): CarrierGuess {
  const n = normalizeTracking(trackingNumber);
  const hinted = hint.toLowerCase();
  const alias: Record<string, string> = {
    "india post": "indiapost",
    delhivery: "delhivery",
    "blue dart": "bluedart",
    dtdc: "dtdc",
    ekart: "ekart",
    xpressbees: "xpressbees",
    shadowfax: "shadowfax",
    "ecom express": "ecom",
    amazon: "amazon",
    fedex: "fedex",
    ups: "ups",
    dhl: "dhl",
  };
  if (alias[hinted]) {
    const found = CARRIERS.find((c) => c.id === alias[hinted]);
    return { id: alias[hinted], label: found?.label || hint, trackingNumber: n };
  }
  for (const carrier of CARRIERS) {
    if (carrier.test(n)) return { id: carrier.id, label: carrier.label, trackingNumber: n };
  }
  return { id: "unknown", label: "Unknown carrier", trackingNumber: n };
}

export function extractShipments(text: string, meta: { from?: string; subject?: string } = {}) {
  const blob = `${meta.from || ""} ${meta.subject || ""} ${text || ""}`;
  const lower = blob.toLowerCase();
  const market = /amazon/.test(lower)
    ? "Amazon"
    : /flipkart/.test(lower)
      ? "Flipkart"
      : /meesho/.test(lower)
        ? "Meesho"
        : /myntra/.test(lower)
          ? "Myntra"
          : "";
  const found: { trackingNumber: string; carrier: string; carrierLabel: string; title: string; source: "gmail" }[] = [];
  const seen = new Set<string>();
  const consider = (raw: string) => {
    const n = normalizeTracking(raw);
    if (n.length < 8 || seen.has(n)) return;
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
  const labelled =
    /(?:tracking\s*(?:id|number|no\.?|#)?|awb\s*(?:no\.?|number)?|waybill(?:\s*no\.?)?|consignment\s*(?:no\.?|number)?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{6,24})/gi;
  for (const match of blob.matchAll(labelled)) consider(match[1]);
  for (const match of blob.toUpperCase().matchAll(/\b([A-Z]{2}\d{9}IN|1Z[A-Z0-9]{16}|TBA[A-Z0-9]{8,}|FMPC[A-Z0-9]+)\b/g)) consider(match[1]);
  if (market) {
    for (const match of blob.matchAll(/\b(\d{10,15})\b/g)) consider(match[1]);
  }
  return found;
}

export async function trackFromBrowser(
  trackingNumber: string,
  keys: { aftershipKey?: string; seventeenTrackKey?: string },
  carrierHint = "",
): Promise<{ status: string; statusText: string; timeline: ParcelEvent[]; carrier: string; carrierLabel: string; source: string }> {
  const carrier = detectCarrier(trackingNumber, carrierHint);
  if (keys.aftershipKey) {
    const slug = carrier.id === "unknown" ? "" : carrier.id;
    const path = slug
      ? `https://api.aftership.com/tracking/2024-10/trackings/${slug}/${encodeURIComponent(carrier.trackingNumber)}`
      : `https://api.aftership.com/tracking/2024-10/trackings?keyword=${encodeURIComponent(carrier.trackingNumber)}`;
    const res = await fetch(path, { headers: { "as-api-key": keys.aftershipKey } });
    const json = (await res.json()) as {
      data?: { tracking?: { tag?: string; subtag_message?: string; checkpoints?: { checkpoint_time?: string; tag?: string; message?: string; location?: string }[] } };
      meta?: { message?: string };
    };
    if (!res.ok) throw new Error(json.meta?.message || `AfterShip HTTP ${res.status}`);
    const tracking = json.data?.tracking;
    return {
      carrier: carrier.id,
      carrierLabel: carrier.label,
      status: tracking?.tag || "updated",
      statusText: tracking?.subtag_message || tracking?.tag || "Updated",
      timeline: (tracking?.checkpoints || []).map((c) => ({
        at: c.checkpoint_time || "",
        status: c.tag || "",
        detail: [c.message, c.location].filter(Boolean).join(" · "),
      })),
      source: "aftership",
    };
  }
  if (keys.seventeenTrackKey) {
    const headers = { "Content-Type": "application/json", "17token": keys.seventeenTrackKey };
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
    const json = (await res.json()) as {
      data?: { accepted?: { track_info?: { latest_status?: { status?: string }; latest_event?: { description?: string }; tracking?: { providers?: { events?: { time_iso?: string; stage?: string; description?: string; location?: string }[] }[] } } }[] };
    };
    const track = json.data?.accepted?.[0]?.track_info;
    if (!track) throw new Error("17TRACK returned no tracking yet. The background checker will retry.");
    const events = track.tracking?.providers?.[0]?.events || [];
    return {
      carrier: carrier.id,
      carrierLabel: carrier.label,
      status: track.latest_status?.status || "updated",
      statusText: track.latest_event?.description || "Updated",
      timeline: events.map((e) => ({ at: e.time_iso || "", status: e.stage || "", detail: [e.description, e.location].filter(Boolean).join(" · ") })),
      source: "17track",
    };
  }
  throw new Error("No tracking key in this browser. Saathi will check on the GitHub Actions computer.");
}
