import assert from "node:assert/strict";
import test from "node:test";
import { workSampleReportSchema } from "./profile.moderation.schema";

test("work-sample reports accept supported reasons and normalize optional details", () => {
  const parsed = workSampleReportSchema.parse({ reason: "stolen_work", details: "  The original is linked here.  " });
  assert.equal(parsed.reason, "stolen_work");
  assert.equal(parsed.details, "The original is linked here.");
  assert.deepEqual(workSampleReportSchema.parse({ reason: "other" }), { reason: "other", details: null });
});

test("work-sample reports reject unsupported reasons and oversized notes", () => {
  assert.equal(workSampleReportSchema.safeParse({ reason: "spam" }).success, false);
  assert.equal(workSampleReportSchema.safeParse({ reason: "other", details: "x".repeat(801) }).success, false);
});
