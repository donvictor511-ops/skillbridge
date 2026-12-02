import assert from "node:assert/strict";
import test from "node:test";
import { planDiscoveryPageSlots } from "./discover.ranking";
import { discoverQuerySchema } from "./discover.schema";

test("discovery accepts a supported availability filter", () => {
  assert.equal(discoverQuerySchema.safeParse({ availabilityStatus: "available" }).success, true);
  assert.equal(discoverQuerySchema.safeParse({ availabilityStatus: "maybe" }).success, false);
});

test("recommended discovery rotates one no-work profile per twelve results", () => {
  const firstPage = planDiscoveryPageSlots({ page: 1, limit: 12, total: 200, primaryTotal: 100, noWorkTotal: 100 });
  const secondPage = planDiscoveryPageSlots({ page: 2, limit: 12, total: 200, primaryTotal: 100, noWorkTotal: 100 });

  assert.equal(firstPage.primaryTake, 11);
  assert.equal(firstPage.noWorkTake, 1);
  assert.deepEqual(firstPage.slots.at(-1), "noWork");
  assert.equal(secondPage.primarySkip, 11);
  assert.equal(secondPage.noWorkSkip, 1);
  assert.equal(secondPage.primaryTake, 11);
  assert.equal(secondPage.noWorkTake, 1);
});

test("profiles with no visible work fill results after work profiles run out", () => {
  const firstPage = planDiscoveryPageSlots({ page: 1, limit: 12, total: 20, primaryTotal: 2, noWorkTotal: 18 });
  const secondPage = planDiscoveryPageSlots({ page: 2, limit: 12, total: 20, primaryTotal: 2, noWorkTotal: 18 });

  assert.equal(firstPage.slots.length, 12);
  assert.equal(firstPage.primaryTake, 2);
  assert.equal(firstPage.noWorkTake, 10);
  assert.equal(secondPage.primarySkip, 2);
  assert.equal(secondPage.noWorkSkip, 10);
  assert.equal(secondPage.slots.length, 8);
  assert.equal(secondPage.noWorkTake, 8);
});

test("work-only result sets keep ordinary pagination", () => {
  const secondPage = planDiscoveryPageSlots({ page: 2, limit: 12, total: 40, primaryTotal: 40, noWorkTotal: 0 });

  assert.equal(secondPage.primarySkip, 12);
  assert.equal(secondPage.primaryTake, 12);
  assert.equal(secondPage.noWorkTake, 0);
  assert.ok(secondPage.slots.every((slot) => slot === "primary"));
});
