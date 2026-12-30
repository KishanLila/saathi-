import { useState } from "react";
import { CONNECTOR_CARDS } from "../connectors/registry";
import type { AppSettings } from "../types";
import { ConnectorsView } from "./ConnectorsView";
import { SkillsView } from "./SkillsView";

const FEATURES = [
  ["#/parcels", "Parcels"],
  ["#/markets", "Markets"],
  ["#/trains", "Trains"],
  ["#/notes", "Notes"],
  ["#/study", "Study"],
  ["#/govt", "Government services"],
  ["#/bills", "Bills"],
  ["#/prices", "Prices"],
  ["#/scan", "Scanner"],
  ["#/whatsapp", "WhatsApp"],
  ["#/occasions", "Occasions"],
  ["#/screen", "Screen helper"],
  ["#/about", "About me"],
  ["#/activity", "Activity"],
] as const;

export function PluginsPage({ settings, onChange }: { settings: AppSettings; onChange: (next: AppSettings) => void }) {
  const [manage, setManage] = useState(false);
  const connected = CONNECTOR_CARDS.filter((card) => Boolean(settings.connectors[card.id as keyof AppSettings["connectors"]])).length;

  if (manage) {
    return (
      <div className="page">
        <button onClick={() => setManage(false)}>Back to plugins</button>
        <h1>Manage plugins and skills</h1>
        <h2>Installed</h2>
        <ConnectorsView settings={settings} onChange={onChange} />
        <h2>Private skills</h2>
        <SkillsView settings={settings} />
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Connect apps</h1>
      <p className="muted">Search plugins and skills this bot can use.</p>
      <button className="plugin-manage" onClick={() => setManage(true)}>
        <strong>Your plugins</strong>
        <span className="muted">{connected} connected</span>
      </button>
      <p className="muted">Manage plugins and skills</p>
      <ConnectorsView settings={settings} onChange={onChange} />
      <h2>Saathi tools</h2>
      <div className="settings-card">
        {FEATURES.map(([hash, label]) => (
          <a key={hash} className="settings-row" href={hash}>
            <span>{label}</span>
            <span className="chevron">›</span>
          </a>
        ))}
      </div>
    </div>
  );
}
