import assert from "node:assert/strict";
import test from "node:test";
import { maskPhoneNumber, normalizePhoneNumber } from "./twilio.service";

test("normalizePhoneNumber accepts formatted E.164 phone numbers", () => {
  assert.equal(normalizePhoneNumber(" +234 707-152-0394 "), "+2347071520394");
  assert.equal(normalizePhoneNumber("+1 (415) 555-2671"), "+14155552671");
});

test("normalizePhoneNumber rejects non-E.164 numbers", () => {
  assert.throws(() => normalizePhoneNumber("07071520394"), /E\.164/);
  assert.throws(() => normalizePhoneNumber("+0123456789"), /E\.164/);
  assert.throws(() => normalizePhoneNumber("+123"), /E\.164/);
});

test("maskPhoneNumber hides middle digits while keeping country prefix and last 4 digits", () => {
  assert.equal(maskPhoneNumber("+2347071520394"), "+234••••0394");
  assert.equal(maskPhoneNumber("+14155552671"), "+141••••2671");
});
