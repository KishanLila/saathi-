import test from "node:test";
import assert from "node:assert/strict";

function istDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function dayDiff(updatedAt, now) {
  const a = Date.parse(`${istDay(updatedAt)}T00:00:00+05:30`);
  const b = Date.parse(`${istDay(now)}T00:00:00+05:30`);
  return Math.round((b - a) / 86400000);
}
function chatBucket(chat, now) {
  if (chat.pinned) return "Pinned";
  const diff = dayDiff(chat.updatedAt, now);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff <= 7) return "Previous 7 days";
  return "Older";
}

function groupHistory(chats, now) {
  const folders = new Map();
  const buckets = { Pinned: [], Today: [], Yesterday: [], "Previous 7 days": [], Older: [] };
  for (const chat of chats) {
    if (chat.folder && !chat.pinned) {
      const list = folders.get(chat.folder) || [];
      list.push(chat);
      folders.set(chat.folder, list);
      continue;
    }
    buckets[chatBucket(chat, now)].push(chat);
  }
  const groups = [];
  for (const label of ["Pinned", "Today", "Yesterday", "Previous 7 days", "Older"]) {
    if (buckets[label].length) groups.push({ label, chats: buckets[label] });
  }
  for (const [folder, rows] of folders) groups.push({ label: `Folder · ${folder}`, chats: rows });
  return groups;
}

function mergeChatSync(local, remote) {
  const deleted = new Map();
  for (const row of [...local.deleted, ...remote.deleted]) {
    deleted.set(row.id, Math.max(deleted.get(row.id) || 0, row.updatedAt));
  }
  const chats = new Map();
  for (const chat of [...local.chats, ...remote.chats]) {
    const previous = chats.get(chat.id);
    if (!previous || chat.updatedAt > previous.updatedAt) chats.set(chat.id, chat);
  }
  const kept = [...chats.values()]
    .filter((chat) => (deleted.get(chat.id) || 0) < chat.updatedAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const tombstones = [...deleted.entries()]
    .filter(([id, updatedAt]) => {
      const chat = chats.get(id);
      return !chat || updatedAt >= chat.updatedAt;
    })
    .map(([id, updatedAt]) => ({ id, updatedAt }));
  return { chats: kept, deleted: tombstones };
}

test("chat history groups by India calendar day and pins first", () => {
  const now = Date.parse("2026-12-30T12:00:00+05:30");
  assert.equal(chatBucket({ updatedAt: now, pinned: true }, now), "Pinned");
  assert.equal(chatBucket({ updatedAt: now }, now), "Today");
  assert.equal(chatBucket({ updatedAt: now - 86400000 }, now), "Yesterday");
  assert.equal(chatBucket({ updatedAt: now - 3 * 86400000 }, now), "Previous 7 days");
  assert.equal(chatBucket({ updatedAt: now - 10 * 86400000 }, now), "Older");
});

test("folders stay separate and pinned chats stay at the top", () => {
  const now = Date.parse("2026-12-30T12:00:00+05:30");
  const groups = groupHistory([
    { id: "a", title: "Pinned note", pinned: true, folder: "Work", updatedAt: now },
    { id: "b", title: "Today note", updatedAt: now },
    { id: "c", title: "Work note", folder: "Work", updatedAt: now - 86400000 },
  ], now);
  assert.deepEqual(groups.map((group) => group.label), ["Pinned", "Today", "Folder · Work"]);
  assert.equal(groups[0].chats[0].id, "a");
  assert.equal(groups[2].chats[0].id, "c");
});

test("chat sync keeps the newer chat and honours a later delete", () => {
  const merged = mergeChatSync(
    {
      chats: [
        { id: "keep", title: "Local title", updatedAt: 10, pinned: false },
        { id: "gone", title: "Delete me", updatedAt: 12 },
      ],
      deleted: [],
    },
    {
      chats: [
        { id: "keep", title: "Remote title", updatedAt: 20, pinned: true, folder: "Work" },
        { id: "new", title: "From phone", updatedAt: 15 },
      ],
      deleted: [{ id: "gone", updatedAt: 30 }],
    },
  );
  assert.deepEqual(merged.chats.map((chat) => chat.id), ["keep", "new"]);
  assert.equal(merged.chats[0].title, "Remote title");
  assert.equal(merged.chats[0].pinned, true);
  assert.equal(merged.chats[0].folder, "Work");
  assert.equal(merged.deleted[0].id, "gone");
});
