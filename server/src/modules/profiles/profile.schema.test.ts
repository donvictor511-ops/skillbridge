import assert from "node:assert/strict";
import test from "node:test";
import { updateProfileSchema } from "./profile.schema";

test("profile availability can be selected, cleared, or left unchanged", () => {
  for (const availabilityStatus of ["available", "selectively_available", "not_available"] as const) {
    assert.equal(updateProfileSchema.safeParse({ availabilityStatus }).success, true);
  }
  assert.equal(updateProfileSchema.safeParse({ availabilityStatus: null }).success, true);
  assert.equal(updateProfileSchema.safeParse({ availabilityStatus: "maybe" }).success, false);
});
