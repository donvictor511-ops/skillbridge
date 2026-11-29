import assert from "node:assert/strict";
import test from "node:test";
import { messageNotificationPreview } from "./messageNotificationPreview";

test("message notification shows the exact text sent", () => {
  const message = "Can you review the project plan tonight?";
  assert.equal(messageNotificationPreview(message, undefined), message);
});

test("message notification identifies photo and voice attachments", () => {
  assert.equal(messageNotificationPreview("", "image"), "Sent a photo");
  assert.equal(messageNotificationPreview("Look at this", "image"), "Look at this · Sent a photo");
  assert.equal(messageNotificationPreview("", "audio"), "Sent a voice message");
  assert.equal(messageNotificationPreview("Listen", "audio"), "Listen · Sent a voice message");
});
