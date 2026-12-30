import { useEffect, useMemo, useState } from "react";
import { addMemory, deleteMemory, restoreMemories, searchMemories, updateMemory } from "../lib/memory";
import { offerUndo } from "../lib/undo";
import { loadProfile, type MemoryItem, type ShareMode } from "../lib/profile";

export function MemoryView({ botId = "" }: { botId?: string }) {
  const [tick, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [draft, setDraft] = useState("");
  const [draftCategory, setDraftCategory] = useState("General");
  const [botOnly, setBotOnly] = useState(false);
  const memories = useMemo(() => searchMemories(query, category), [query, category, tick]);
  const categories = Array.from(new Set(["General", ...loadProfile().memories.map((memory) => memory.category || "General")]));

  function refresh() {
    setTick((n) => n + 1);
  }

  useEffect(() => {
    const onChange = () => refresh();
    window.addEventListener("lumen-profile", onChange);
    return () => window.removeEventListener("lumen-profile", onChange);
  }, []);

  return (
    <section className="card memory-screen">
      <h2>Memory</h2>
      <p className="muted">Shared memories are used by every bot. A bot-specific memory stays with that bot.</p>
      <label>Search<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search memories" /></label>
      <div className="settings-card">
        <button className="settings-row" onClick={() => setCategory("")}>
          <span>All categories</span>
          {!category && <span className="row-value">✓</span>}
        </button>
        {categories.map((item) => (
          <button key={item} className="settings-row" onClick={() => setCategory(item)}>
            <span>{item}</span>
            {category === item && <span className="row-value">✓</span>}
          </button>
        ))}
      </div>
      <label>Add a memory<input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Something to remember" /></label>
      <label>New category<input value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} /></label>
      {botId && (
        <div className="settings-row">
          <span>Only this bot</span>
          <button className={`pill-switch ${botOnly ? "on" : ""}`} aria-label="Only this bot" onClick={() => setBotOnly((value) => !value)} />
        </div>
      )}
      <button
        className="primary"
        onClick={() => {
          if (!draft.trim()) return;
          addMemory(draft, { category: draftCategory || "General", botId: botOnly ? botId : "" });
          setDraft("");
          refresh();
        }}
      >
        Save memory
      </button>
      {memories.map((memory) => (
        <MemoryRow key={memory.id} memory={memory} onChange={refresh} />
      ))}
      {!memories.length && <p className="hint">No memories match.</p>}
    </section>
  );
}

function MemoryRow({ memory, onChange }: { memory: MemoryItem; onChange: () => void }) {
  return (
    <div className="profile-row">
      <label>
        Fact
        <input value={memory.text} onChange={(e) => { updateMemory(memory.id, { text: e.target.value }); onChange(); }} />
      </label>
      <label>
        Category
        <input value={memory.category || "General"} onChange={(e) => { updateMemory(memory.id, { category: e.target.value }); onChange(); }} />
      </label>
      <label>
        Sharing
        <select value={memory.share} onChange={(e) => { updateMemory(memory.id, { share: e.target.value as ShareMode }); onChange(); }}>
          <option value="ai">Share with AI</option>
          <option value="jobs">Background jobs only</option>
          <option value="never">Never share with AI</option>
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={Boolean(memory.pinned)} onChange={(e) => { updateMemory(memory.id, { pinned: e.target.checked }); onChange(); }} />
        Pin
      </label>
      <p className="hint">{memory.botId ? "This bot only" : "Shared with every bot"}</p>
      <button className="danger" onClick={() => {
        if (!confirm("Delete this memory? You can undo this from the snackbar.")) return;
        const removed = deleteMemory(memory.id);
        onChange();
        if (removed) offerUndo("Memory deleted", () => { restoreMemories([removed]); onChange(); });
      }}>Delete</button>
    </div>
  );
}
