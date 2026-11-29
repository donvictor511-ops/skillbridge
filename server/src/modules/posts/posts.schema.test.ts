import assert from "node:assert/strict";
import test from "node:test";
import { postDraftPayloadSchema } from "./posts.schema";

test("drafts accept text and a supported audience", () => {
  const result = postDraftPayloadSchema.safeParse({ content: "Work in progress", visibility: "connections" });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.visibility, "connections");
});

test("drafts accept media without text", () => {
  const result = postDraftPayloadSchema.safeParse({ content: "", visibility: "private", imageUrl: "https://cdn.example.test/photo.jpg" });
  assert.equal(result.success, true);
});

test("drafts reject empty content, mixed media, and insecure media URLs", () => {
  assert.equal(postDraftPayloadSchema.safeParse({ content: " " }).success, false);
  assert.equal(postDraftPayloadSchema.safeParse({ content: "Caption", imageUrl: "https://cdn.example.test/photo.jpg", videoUrl: "https://cdn.example.test/video.mp4" }).success, false);
  assert.equal(postDraftPayloadSchema.safeParse({ content: "", imageUrl: "http://cdn.example.test/photo.jpg" }).success, false);
});
