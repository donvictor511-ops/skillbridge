import assert from "node:assert/strict";
import test from "node:test";
import { projectSchema, reorderFeaturedProjectsSchema } from "./profile.portfolio.schema";

test("work samples default to a project and member visibility for existing clients", () => {
  const result = projectSchema.safeParse({
    title: "Community landing page",
    description: "Designed and built a responsive community website.",
    projectUrl: "",
    imageUrl: "",
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.workType, "project");
  assert.equal(result.data.visibility, "members");
  assert.equal(result.data.isFeatured, false);
  assert.equal(result.data.projectUrl, null);
});

test("work samples accept different professional categories and optional evidence", () => {
  const result = projectSchema.safeParse({
    title: "Spring product campaign",
    description: "Created product photography and campaign materials.",
    workType: "marketing_campaign",
    professionalField: "Digital marketing",
    role: "Campaign lead",
    completedAt: "2026-05-14",
    outcome: "Increased qualified enquiries by 18%.",
    projectUrl: "https://example.test/campaign",
    repositoryUrl: "",
    imageUrl: "",
    visibility: "public",
    isFeatured: true,
    skillIds: [],
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.workType, "marketing_campaign");
  assert.equal(result.data.completedAt?.toISOString(), "2026-05-14T00:00:00.000Z");
  assert.equal(result.data.visibility, "public");
  assert.equal(result.data.isFeatured, true);
});

test("work samples reject unsafe links, invalid dates, and unknown categories", () => {
  const base = { title: "Sample", description: "A work sample." };
  assert.equal(projectSchema.safeParse({ ...base, projectUrl: "javascript:alert(1)" }).success, false);
  assert.equal(projectSchema.safeParse({ ...base, completedAt: "2026-02-31" }).success, false);
  assert.equal(projectSchema.safeParse({ ...base, workType: "unverified" }).success, false);
});

test("featured work ordering accepts up to three unique work ids", () => {
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
  assert.deepEqual(reorderFeaturedProjectsSchema.parse({ projectIds: ids }).projectIds, ids);
  assert.equal(reorderFeaturedProjectsSchema.safeParse({ projectIds: [...ids, ids[0]] }).success, false);
  assert.equal(reorderFeaturedProjectsSchema.safeParse({ projectIds: [...ids, "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"] }).success, false);
});
