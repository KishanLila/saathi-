import { useState } from "react";
import type { SaathiBot } from "../lib/bots";
import type { AppSettings } from "../types";
import { ActivityView } from "./ActivityView";
import { BotProfile } from "./BotProfile";
import { LibraryView } from "./LibraryView";
import { RoutinesView } from "./RoutinesView";
import { SkillsView } from "./SkillsView";

const TABS = ["Details", "Routines", "Library", "Computer", "Members"] as const;

export function DetailsPane({
  settings,
  bot,
  onBot,
  onClose,
  onDuplicate,
  onHide,
  onDelete,
}: {
  settings: AppSettings;
  bot: SaathiBot;
  onBot: (next: SaathiBot) => void;
  onClose: () => void;
  onDuplicate: (bot: SaathiBot) => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Details");

  return (
    <aside className="gb-details">
      <header className="gb-details-head">
        <strong>Details</strong>
        <button onClick={onClose}>Close</button>
      </header>
      <div className="gb-details-tabs">
        {TABS.map((item) => (
          <button key={item} className={tab === item ? "on" : ""} onClick={() => setTab(item)}>{item}</button>
        ))}
      </div>
      {tab === "Details" && (
        <BotProfile
          bot={bot}
          settings={settings}
          onBot={onBot}
          onDuplicate={onDuplicate}
          onHide={onHide}
          onDelete={onDelete}
          onOpen={(row) => {
            if (row === "routines") setTab("Routines");
            else if (row === "library") setTab("Library");
            else if (row === "computer" || row === "jobs") setTab("Computer");
            else if (row === "skills") location.hash = "#/skills";
            else if (row === "telegram") location.hash = "#/settings";
          }}
        />
      )}
      {tab === "Routines" && <RoutinesView settings={settings} />}
      {tab === "Library" && <LibraryView settings={settings} onAttach={() => {}} />}
      {tab === "Computer" && (
        <div className="gb-details-body">
          <ActivityView settings={settings} />
        </div>
      )}
      {tab === "Members" && (
        <div className="gb-details-body">
          <p><strong>{settings.displayName}</strong> · you</p>
          <SkillsView settings={settings} />
        </div>
      )}
    </aside>
  );
}
