import assert from "node:assert/strict";
import test from "node:test";
import { projectSchema } from "./profile.portfolio.schema";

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
