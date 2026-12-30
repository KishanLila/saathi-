import { useMemo, useState } from "react";
import { groupHistory, visibleHistory } from "../lib/chatHistory";
import { restoreChat } from "../lib/db";
import { offerUndo } from "../lib/undo";
import { Skeleton } from "./Skeleton";
import type { ChatThread } from "../types";

export function ChatHistory({
  chats,
  botId,
  activeId,
  onNew,
  onOpen,
  onChange,
  onDelete,
  loading = false,
}: {
  chats: ChatThread[];
  botId: string;
  activeId: string;
  onNew: () => void;
  onOpen: (chat: ChatThread) => void;
  onChange: (chat: ChatThread) => void;
  onDelete: (id: string) => void;
  loading?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [menu, setMenu] = useState<ChatThread | null>(null);
  const shown = useMemo(() => visibleHistory(chats, botId, query, archived), [chats, botId, query, archived]);
  const groups = useMemo(() => groupHistory(shown), [shown]);

  return (
    <section className="chat-history">
      <button className="primary" onClick={onNew}>New chat</button>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" />
      <button onClick={() => setArchived((v) => !v)}>{archived ? "Show chats" : "Archive"}</button>
      <div className="chat-history-list">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="muted chat-history-label">{group.label}</p>
            {group.chats.map((chat) => (
              <div key={chat.id} className={`chat-item ${chat.id === activeId ? "on" : ""}`}>
                <button onClick={() => onOpen(chat)}>{chat.pinned ? "📌 " : ""}{chat.title}{chat.folder ? ` · ${chat.folder}` : ""}</button>
                <button className="icon-btn" aria-label="Chat actions" onClick={() => setMenu(chat)}>•••</button>
              </div>
            ))}
          </div>
        ))}
        {loading && <Skeleton rows={4} />}
        {!loading && !groups.length && <p className="hint">{archived ? "No archived chats." : "No chats yet."}</p>}
      </div>
      {menu && (
        <div className="chat-history-menu" onClick={() => setMenu(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <strong>{menu.title}</strong>
            <button onClick={() => {
              const title = prompt("Rename chat", menu.title);
              if (title?.trim()) onChange({ ...menu, title: title.trim(), updatedAt: Date.now() });
              setMenu(null);
            }}>Rename</button>
            <button onClick={() => { onChange({ ...menu, pinned: !menu.pinned, updatedAt: Date.now() }); setMenu(null); }}>{menu.pinned ? "Unpin" : "Pin"}</button>
            <button onClick={() => {
              const folder = prompt("Move to folder", menu.folder || "");
              if (folder !== null) onChange({ ...menu, folder: folder.trim(), updatedAt: Date.now() });
              setMenu(null);
            }}>Move to folder</button>
            <button onClick={() => {
              const next = { ...menu, archived: !menu.archived, updatedAt: Date.now() };
              onChange(next);
              if (next.archived) offerUndo("Chat archived", () => onChange({ ...menu, archived: false, updatedAt: Date.now() }));
              setMenu(null);
            }}>{menu.archived ? "Unarchive" : "Archive"}</button>
            <button onClick={() => { onChange({ ...menu, dontRemember: !menu.dontRemember, updatedAt: Date.now() }); setMenu(null); }}>
              {menu.dontRemember ? "Remember this chat" : "Don't remember this chat"}
            </button>
            <button className="danger" onClick={() => {
              if (!confirm(`Delete “${menu.title}”? You can undo this from the snackbar.`)) return;
              const chat = menu;
              onDelete(chat.id);
              offerUndo("Chat deleted", () => restoreChat(chat));
              setMenu(null);
            }}>Delete</button>
            <button onClick={() => setMenu(null)}>Close</button>
          </div>
        </div>
      )}
    </section>
  );
}
