import type { SaathiBot } from "../lib/bots";
import { Logo } from "./Logo";

const ROWS = ["Routines", "Library", "Computer", "Members", "Instructions", "Notifications", "Edit", "Skills"] as const;

export function PhoneBotProfile({
  bot,
  onBack,
  onOpen,
  onEdit,
}: {
  bot: SaathiBot;
  onBack: () => void;
  onOpen: (row: (typeof ROWS)[number]) => void;
  onEdit: () => void;
}) {
  return (
    <div className="page">
      <button onClick={onBack}>Back</button>
      <div className="brand-row">
        <Logo name={bot.name} avatar={bot.avatar} size={56} />
        <div>
          <h1>{bot.name}</h1>
          <p className="muted">{bot.description}</p>
        </div>
      </div>
      {ROWS.map((row) => (
        <button key={row} className="phone-settings-row" onClick={() => (row === "Edit" ? onEdit() : onOpen(row))}>
          {row}
        </button>
      ))}
    </div>
  );
}
