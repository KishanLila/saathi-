import test from "node:test";
import assert from "node:assert/strict";
import { detectCarrier, extractShipments, isDelivered, parcelWatchSuggestion } from "../lib/parcels.mjs";
import { classifyChallenge } from "../lib/challenge.mjs";

test("detects Indian and international carriers", () => {
  assert.equal(detectCarrier("EE123456789IN").id, "indiapost");
  assert.equal(detectCarrier("1Z999AA10123456784").id, "ups");
  assert.equal(detectCarrier("TBA123456789000").id, "amazon");
  assert.equal(detectCarrier("FMPC1234567890").id, "ekart");
  assert.equal(detectCarrier("SF12345678AB").id, "shadowfax");
  assert.equal(detectCarrier("DL123456789012").id, "delhivery");
});

test("extracts tracking numbers from marketplace mail", () => {
  const hits = extractShipments("Your Flipkart order has shipped. AWB: FMPC1234567890", {
    from: "orders@flipkart.com",
    subject: "Shipped",
  });
  assert.equal(hits[0].trackingNumber, "FMPC1234567890");
  assert.equal(hits[0].carrier, "ekart");
});

test("delivered detection ignores out for delivery", () => {
  assert.equal(isDelivered("delivered", "Item Delivered"), true);
  assert.equal(isDelivered("out_for_delivery", "Out for delivery"), false);
});

test("parcel watch suggestion checks every 3 hours", () => {
  const sug = parcelWatchSuggestion({ id: "p1", trackingNumber: "EE123456789IN", carrierLabel: "India Post" });
  assert.equal(sug.routine.schedule.everyHours, 3);
});

test("security pages are classified without solving them", () => {
  assert.equal(classifyChallenge("Please complete the CAPTCHA"), "captcha");
  assert.equal(classifyChallenge("Enter the OTP sent to your phone"), "otp");
  assert.equal(classifyChallenge("Answer this security question"), "security_question");
  assert.equal(classifyChallenge("Welcome to tracking"), null);
});
