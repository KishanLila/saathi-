import test from "node:test";
import assert from "node:assert/strict";

function lastWriteWins(local, remote) {
  if (!local) return remote;
  if (!remote) return local;
  return remote.updatedAt > local.updatedAt ? remote : local;
}

test("last write wins keeps the newer item", () => {
  const local = { id: "bots", updatedAt: 10, payload: "old" };
  const remote = { id: "bots", updatedAt: 20, payload: "new" };
  assert.equal(lastWriteWins(local, remote).payload, "new");
  assert.equal(lastWriteWins(remote, local).payload, "new");
});

test("equal timestamps keep the local item", () => {
  const local = { id: "vault", updatedAt: 5, payload: "here" };
  const remote = { id: "vault", updatedAt: 5, payload: "there" };
  assert.equal(lastWriteWins(local, remote).payload, "here");
});
