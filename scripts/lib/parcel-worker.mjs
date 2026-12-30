import { nowIso, readJson, uid, writeJson } from "./io.mjs";
import { notify } from "./notify.mjs";
import {
  detectCarrier,
  extractShipments,
  generalSuggestions,
  isDelivered,
  parcelWatchSuggestion,
  trackParcel,
} from "./parcels.mjs";

export async function addParcel(input) {
  const file = await readJson("routines/parcels.json", { parcels: [] });
  const carrier = detectCarrier(input.trackingNumber, input.carrier || "");
  if (file.parcels.some((p) => p.trackingNumber === carrier.trackingNumber && !p.delivered)) {
    return file.parcels.find((p) => p.trackingNumber === carrier.trackingNumber);
  }
  const parcel = {
    id: uid("pcl"),
    trackingNumber: carrier.trackingNumber,
    carrier: carrier.id,
    carrierLabel: carrier.label,
    title: input.title || `${carrier.label} parcel`,
    source: input.source || "manual",
    status: "pending",
    statusText: "Waiting for the first check",
    timeline: [],
    createdAt: nowIso(),
    suggestedRoutine: true,
  };
  file.parcels.unshift(parcel);
  await writeJson("routines/parcels.json", file);
  await addSuggestion(parcelWatchSuggestion(parcel));
  return parcel;
}

export async function ingestMailShipments(messages) {
  const added = [];
  for (const message of messages || []) {
    for (const hit of extractShipments(`${message.subject}\n${message.snippet}`, message)) {
      added.push(await addParcel(hit));
    }
  }
  return added;
}

export async function checkParcels({ force = false } = {}) {
  const file = await readJson("routines/parcels.json", { parcels: [] });
  const kept = [];
  const changes = [];
  for (const parcel of file.parcels || []) {
    if (parcel.delivered) continue;
    const age = parcel.lastCheckedAt ? Date.now() - Date.parse(parcel.lastCheckedAt) : Infinity;
    if (!force && parcel.status !== "pending" && age < 3 * 60 * 60 * 1000) {
      kept.push(parcel);
      continue;
    }
    try {
      const tracked = await trackParcel(parcel.trackingNumber, parcel.carrier);
      const nextStatus = tracked.statusText || tracked.status;
      const changed = parcel.statusText && parcel.statusText !== nextStatus && parcel.status !== "pending";
      const updated = {
        ...parcel,
        carrier: tracked.carrier || parcel.carrier,
        carrierLabel: tracked.carrierLabel || parcel.carrierLabel,
        status: tracked.status,
        statusText: nextStatus,
        timeline: tracked.timeline?.length ? tracked.timeline : parcel.timeline,
        lastCheckedAt: nowIso(),
        delivered: isDelivered(tracked.status, tracked.statusText),
      };
      if (changed || parcel.status === "pending") {
        changes.push(updated);
        await notify(`Parcel ${updated.trackingNumber}`, `${updated.carrierLabel}: ${updated.statusText}`);
      }
      if (updated.delivered) {
        await appendParcelResult(updated, true);
        continue;
      }
      kept.push(updated);
    } catch (err) {
      if (err?.name === "ChallengeError") {
        kept.push({ ...parcel, status: "needs_user", statusText: err.challenge?.prompt || "Needs you", lastCheckedAt: nowIso() });
        await notify("Parcel check needs you", err.challenge?.prompt || "Open Saathi and complete the security check.");
        continue;
      }
      kept.push({
        ...parcel,
        status: "error",
        statusText: err instanceof Error ? err.message : String(err),
        lastCheckedAt: nowIso(),
      });
    }
  }
  await writeJson("routines/parcels.json", { parcels: kept });
  await refreshSuggestions(kept);
  return { parcels: kept, changes };
}

async function appendParcelResult(parcel, delivered) {
  const results = await readJson("routines/results.json", { updatedAt: null, encrypted: false, items: [] });
  if (results.encrypted) return;
  const items = results.items || [];
  items.unshift({
    id: uid("res"),
    kind: "parcel",
    title: delivered ? `Delivered: ${parcel.trackingNumber}` : `Parcel ${parcel.trackingNumber}`,
    body: `${parcel.carrierLabel}: ${parcel.statusText}`,
    createdAt: nowIso(),
    status: "ok",
  });
  await writeJson("routines/results.json", { updatedAt: nowIso(), encrypted: false, items: items.slice(0, 80) });
}

async function addSuggestion(suggestion) {
  const file = await readJson("routines/suggestions.json", { suggestions: [] });
  if (!(file.suggestions || []).some((s) => s.id === suggestion.id)) {
    file.suggestions = [suggestion, ...(file.suggestions || [])].slice(0, 20);
    await writeJson("routines/suggestions.json", file);
  }
}

async function refreshSuggestions(parcels) {
  const mail = await readJson("routines/mail.json", { enabled: false });
  const routines = await readJson("routines/routines.json", { routines: [] });
  const hasParcelRoutine = (routines.routines || []).some((r) => r.kind === "parcels" && r.enabled);
  const current = await readJson("routines/suggestions.json", { suggestions: [] });
  const extras = generalSuggestions({
    mailEnabled: Boolean(mail.enabled),
    hasParcelRoutine,
    parcelCount: parcels.length,
  });
  const kept = (current.suggestions || []).filter((s) => s.kind === "parcel_watch" && s.parcelId);
  for (const extra of extras) {
    if (!kept.some((s) => s.id === extra.id)) kept.push(extra);
  }
  await writeJson("routines/suggestions.json", { suggestions: kept.slice(0, 20) });
}
