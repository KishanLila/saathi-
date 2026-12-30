import test from "node:test";
import assert from "node:assert/strict";
import { billFromMail, classifyBill, extractAmount, extractDueDate } from "../lib/bills.mjs";
import { parsePrice, shouldAlert } from "../lib/prices.mjs";
import { greetings, tomorrowIst } from "../lib/occasions.mjs";

test("classifies Indian bill mail and extracts amount and due date", () => {
  const mail = {
    from: "bescom@example.com",
    subject: "Electricity bill due 05/01/2027",
    snippet: "Amount due Rs. 1,240.00",
  };
  assert.equal(classifyBill(`${mail.subject} ${mail.snippet}`), "electricity");
  assert.equal(extractAmount(mail.snippet), "1240.00");
  assert.equal(extractDueDate(mail.subject), "2027-01-05");
  const bill = billFromMail(mail);
  assert.equal(bill.kind, "electricity");
  assert.equal(bill.paid, false);
});

test("parses rupee prices and alerts on target or percent drop", () => {
  assert.equal(parsePrice("Deal price ₹1,299"), 1299);
  assert.match(shouldAlert({ targetPrice: 1000, lastPrice: 1400, dropPercent: 10 }, 990), /target/);
  assert.match(shouldAlert({ lastPrice: 1000, dropPercent: 10 }, 880), /dropped/);
  assert.equal(shouldAlert({ lastPrice: 1000, dropPercent: 10 }, 950), null);
});

test("festival and birthday greetings exist in three languages", () => {
  assert.equal(greetings("Diwali", "festival").length, 3);
  assert.match(greetings("Asha", "birthday")[1], /जन्मदिन/);
  assert.match(tomorrowIst(new Date("2026-12-30T10:00:00.000Z")), /^\d{4}-\d{2}-\d{2}$/);
});

import { marketAlert, parseYahooChart } from "../lib/markets.mjs";
import { derivSocketUrl } from "../lib/deriv.mjs";
import { isConfirmed, journeyPassed, parsePnrText, validPnr } from "../lib/trains.mjs";
import { isOfficialGovHost } from "../lib/govt.mjs";
import { weeklySummary } from "../lib/health.mjs";

test("market alerts fire on a cross or a percent move", () => {
  assert.match(marketAlert({ label: "RELIANCE", target: 100, lastPrice: 99, movePercent: 0 }, 101), /crossed/);
  assert.match(marketAlert({ label: "BTC", lastPrice: 100, movePercent: 5 }, 106), /moved/);
  assert.equal(marketAlert({ label: "BTC", lastPrice: 100, movePercent: 5 }, 102), null);
  assert.equal(parseYahooChart("RELIANCE.NS", { chart: { result: [{ meta: { regularMarketPrice: 1400, currency: "INR" }, indicators: { quote: [{ close: [1390, 1400] }] } }] } }).price, 1400);
});

test("Deriv socket uses only the official host and the user's app id", () => {
  assert.equal(derivSocketUrl("1234"), "wss://ws.derivws.com/websockets/v3?app_id=1234");
  assert.throws(() => derivSocketUrl(""), /APP_ID|app id/i);
});

test("PNR helpers recognise confirmation and stop after the journey date", () => {
  assert.equal(validPnr("1234567890"), true);
  assert.equal(validPnr("123"), false);
  assert.equal(isConfirmed("CNF S5 12"), true);
  assert.equal(isConfirmed("WL 12"), false);
  assert.equal(journeyPassed("2026-12-01", new Date("2026-12-30T10:00:00.000Z")), true);
  assert.match(parsePnrText("Train Number 12951 Train Name RAJDHANI Current Status CNF Charting Status Chart Prepared").status, /CNF/);
});

test("government tracking accepts official hosts only", () => {
  assert.equal(isOfficialGovHost("https://www.passportindia.gov.in/psp"), true);
  assert.equal(isOfficialGovHost("https://uidai.gov.in/"), true);
  assert.equal(isOfficialGovHost("https://aadhaar-update.example.com"), false);
});

test("weekly health summary counts done and open tasks", () => {
  const text = weeklySummary([
    { done: true, kind: "water" },
    { done: false, kind: "todo" },
  ]);
  assert.match(text, /1 done/);
  assert.match(text, /1 still open/);
});
