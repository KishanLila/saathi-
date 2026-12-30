import test from "node:test";
import assert from "node:assert/strict";

function visibleBots(bots) {
  return bots
    .filter((bot) => !bot.hidden)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.main) - Number(a.main) || a.createdAt - b.createdAt);
}

test("hidden bots leave the sidebar and pinned bots stay first", () => {
  const bots = [
    { id: "saathi", pinned: true, hidden: false, main: true, createdAt: 1 },
    { id: "nova", pinned: false, hidden: true, main: false, createdAt: 2 },
    { id: "mailo", pinned: true, hidden: false, main: false, createdAt: 3 },
  ];
  assert.deepEqual(visibleBots(bots).map((bot) => bot.id), ["saathi", "mailo"]);
});

test("actions minutes sum run durations", () => {
  const minutes = Math.round(
    [{ created_at: "2026-12-30T06:00:00.000Z", updated_at: "2026-12-30T06:04:00.000Z" }].reduce((sum, run) => {
      return sum + (new Date(run.updated_at).getTime() - new Date(run.created_at).getTime());
    }, 0) / 60000,
  );
  assert.equal(minutes, 4);
});
