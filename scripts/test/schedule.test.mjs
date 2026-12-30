import test from "node:test";
import assert from "node:assert/strict";
import { isMailDue, isRoutineDue, istParts } from "../lib/schedule.mjs";

test("daily routine is due after 08:00 IST if not run today", () => {
  const routine = { enabled: true, schedule: { type: "daily", time: "08:00" } };
  const morning = new Date("2026-12-30T03:00:00.000Z"); // 08:30 IST
  assert.equal(isRoutineDue(routine, null, morning), true);
  assert.equal(isRoutineDue(routine, "2026-12-30T03:05:00.000Z", morning), false);
});

test("daily routine is not due before the scheduled time", () => {
  const routine = { enabled: true, schedule: { type: "daily", time: "08:00" } };
  const early = new Date("2026-12-30T01:00:00.000Z"); // 06:30 IST
  assert.equal(isRoutineDue(routine, null, early), false);
});

test("interval routine waits N hours", () => {
  const routine = { enabled: true, schedule: { type: "interval", everyHours: 2 } };
  const now = new Date("2026-12-30T10:00:00.000Z");
  assert.equal(isRoutineDue(routine, "2026-12-30T09:00:00.000Z", now), false);
  assert.equal(isRoutineDue(routine, "2026-12-30T07:00:00.000Z", now), true);
});

test("mail due respects enabled flag and hours", () => {
  const now = new Date("2026-12-30T10:00:00.000Z");
  assert.equal(isMailDue({ enabled: false, everyHours: 1 }, null, now), false);
  assert.equal(isMailDue({ enabled: true, everyHours: 2 }, "2026-12-30T09:30:00.000Z", now), false);
  assert.equal(isMailDue({ enabled: true, everyHours: 2 }, "2026-12-30T07:00:00.000Z", now), true);
});

test("istParts uses Asia/Kolkata", () => {
  const parts = istParts(new Date("2026-12-30T03:00:00.000Z"));
  assert.equal(parts.time, "08:30");
});
