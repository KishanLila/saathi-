import { useMemo, useState } from "react";
import { hiddenBots, visibleBots, type SaathiBot } from "../lib/bots";
import { BotFace } from "../mascots/Avatar";

export function PhoneHome({
  bots,
  query,
  onQuery,
  onOpen,
  onNew,
  onGroup,
  onPatch,
  onDelete,
}: {
  bots: SaathiBot[];
  query: string;
  onQuery: (value: string) => void;
  onOpen: (bot: SaathiBot) => void;
  onNew: () => void;
  onGroup: () => void;
  onPatch: (id: string, partial: Partial<SaathiBot>) => void;
  onDelete: (id: string) => void;
}) {
  const [menu, setMenu] = useState<SaathiBot | null>(null);
  const [more, setMore] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [plus, setPlus] = useState(false);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleBots(bots).filter((bot) => !q || `${bot.name} ${bot.description}`.toLowerCase().includes(q));
  }, [bots, query]);
  const hidden = hiddenBots(bots);

  return (
    <div className="phone-home">
      <header className="phone-home-head">
        <strong>Saathi</strong>
        <button className="round-btn plus-btn" onClick={() => setPlus((v) => !v)} aria-label="New Bot">+</button>
      </header>
      <p className="settings-kicker">Chats</p>
      {plus && (
        <div className="settings-card">
          <button className="settings-row" onClick={() => { setPlus(false); onNew(); }}>New Bot</button>
          <button className="settings-row" onClick={() => { setPlus(false); onGroup(); }}>New Group Chat</button>
        </div>
      )}
      <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search" />
      <div className="phone-chat-list settings-card">
        {shown.map((bot) => (
          <button
            key={bot.id}
            className="phone-chat settings-row"
            onClick={() => onOpen(bot)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMore(false);
              setMenu(bot);
            }}
          >
            <BotFace name={bot.name} avatar={bot.avatar} characterId={bot.characterId} size={44} />
            <span>
              <strong>{bot.pinned ? "📌 " : ""}{bot.name}{bot.unread ? " •" : ""}</strong>
              <em>{bot.description}</em>
            </span>
          </button>
        ))}
      </div>
      {hidden.length > 0 && (
        <button className="phone-settings-row" onClick={() => setShowHidden((v) => !v)}>Hidden chats</button>
      )}
      {showHidden && hidden.map((bot) => (
        <div key={bot.id} className="watch-row">
          <span>{bot.name}</span>
          <button onClick={() => onPatch(bot.id, { hidden: false })}>Unhide</button>
        </div>
      ))}
      {menu && (
        <div className="gb-dialog-backdrop" onClick={() => setMenu(null)}>
          <div className="card menu-sheet" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { onPatch(menu.id, { pinned: !menu.pinned }); setMenu(null); }}>{menu.pinned ? "Unpin" : "Pin"}</button>
            <button onClick={() => { onPatch(menu.id, { hidden: true }); setMenu(null); }}>Hide</button>
            <button onClick={() => {
              const name = prompt("Rename", menu.name);
              if (name) onPatch(menu.id, { name });
              setMenu(null);
            }}>Rename</button>
            {!menu.main && (
              <>
                <button onClick={() => setMore((v) => !v)}>More</button>
                {more && <button className="danger" onClick={() => {
                  if (!confirm(`Delete “${menu.name}”? This removes the bot from the list.`)) return;
                  onDelete(menu.id);
                  setMenu(null);
                }}>Delete</button>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
