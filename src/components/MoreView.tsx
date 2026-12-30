import { t } from "../lib/i18n";
import type { AppSettings } from "../types";

const LINKS = [
  { hash: "#/markets", key: "markets" as const, flag: "markets" as const },
  { hash: "#/trains", key: "trains" as const, flag: "trains" as const },
  { hash: "#/notes", key: "notes" as const, flag: "notes" as const },
  { hash: "#/study", key: "study" as const, flag: "study" as const },
  { hash: "#/govt", key: "govt" as const, flag: "govt" as const },
  { hash: "#/bills", key: "bills" as const, flag: "bills" as const },
  { hash: "#/prices", key: "prices" as const, flag: "prices" as const },
  { hash: "#/scan", key: "scan" as const, flag: "scanner" as const },
  { hash: "#/whatsapp", key: "whatsapp" as const, flag: "whatsapp" as const },
  { hash: "#/occasions", key: "occasions" as const, flag: "festivals" as const },
  { hash: "#/screen", key: "screen" as const, flag: "screen" as const },
];

export function MoreView({ settings }: { settings: AppSettings }) {
  return (
    <div className="page">
      <h1>{t(settings.uiLang, "more")}</h1>
      <p className="muted">Turn any of these off in Connectors. Each one can also be used from chat.</p>
      <div className="settings-card">
        {LINKS.filter((link) => settings.connectors[link.flag] || (link.flag === "markets" && settings.connectors.deriv)).map((link) => (
          <a key={link.hash} className="settings-row" href={link.hash}>
            <span>{t(settings.uiLang, link.key)}</span>
            <span className="chevron">›</span>
          </a>
        ))}
      </div>
    </div>
  );
}
