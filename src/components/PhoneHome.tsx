import { useMemo, useState } from "react";
import { hiddenBots, visibleBots, type SaathiBot } from "../lib/bots";
import { Logo } from "./Logo";

export function PhoneHome({
  bots,
  query,
  onQuery,
  onOpen,
  onNew,
  onPatch,
  onDelete,
  onSettings,
}: {
  bots: SaathiBot[];
  query: string;
  onQuery: (value: string) => void;
  onOpen: (bot: SaathiBot) => void;
  onNew: () => void;
  onPatch: (id: string, partial: Partial<SaathiBot>) => void;
  onDelete: (id: string) => void;
  onSettings: () => void;
}) {
  const [menu, setMenu] = useState<SaathiBot | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleBots(bots).filter((bot) => !q || `${bot.name} ${bot.description}`.toLowerCase().includes(q));
  }, [bots, query]);
  const hidden = hiddenBots(bots);

  return (
    <div className="phone-home">
      <header className="phone-home-head">
        <strong>Saathi</strong>
        <div className="row-actions">
          <button onClick={onSettings}>Settings</button>
          <button className="primary" onClick={onNew}>New Bot</button>
        </div>
      </header>
      <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search" />
      <div className="phone-chat-list">
        {shown.map((bot) => (
          <button
            key={bot.id}
            className="phone-chat"
            onClick={() => onOpen(bot)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu(bot);
            }}
          >
            <Logo name={bot.name} avatar={bot.avatar} size={40} />
            <span>
              <strong>{bot.pinned ? "📌 " : ""}{bot.name}</strong>
              <em>{bot.description}</em>
            </span>
          </button>
        ))}
      </div>
      {hidden.length > 0 && (
        <button onClick={() => setShowHidden((v) => !v)}>Hidden chats</button>
      )}
      {showHidden && hidden.map((bot) => (
        <div key={bot.id} className="watch-row">
          <span>{bot.name}</span>
          <button onClick={() => onPatch(bot.id, { hidden: false })}>Unhide</button>
        </div>
      ))}
      {menu && (
        <div className="gb-menu" onClick={() => setMenu(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { onPatch(menu.id, { pinned: !menu.pinned }); setMenu(null); }}>{menu.pinned ? "Unpin" : "Pin"}</button>
            <button onClick={() => { onPatch(menu.id, { hidden: true }); setMenu(null); }}>Hide</button>
            <button onClick={() => {
              const name = prompt("Rename bot", menu.name);
              if (name) onPatch(menu.id, { name });
              setMenu(null);
            }}>Rename</button>
            {!menu.main && <button onClick={() => { onDelete(menu.id); setMenu(null); }}>Delete</button>}
          </div>
        </div>
      )}
    </div>
  );
}
