export function messageNotificationPreview(content: string, mediaType: string | undefined, hasWorkSample = false): string {
  const text = content.trim();
  if (mediaType === "audio") return text ? `${text} · Sent a voice message` : "Sent a voice message";
  if (mediaType === "image") return text ? `${text} · Sent a photo` : "Sent a photo";
  if (mediaType === "video") return text ? `${text} · Sent a video` : "Sent a video";
  return text ? text.slice(0, 500) : hasWorkSample ? "Shared a work sample" : "Sent a message";
}
