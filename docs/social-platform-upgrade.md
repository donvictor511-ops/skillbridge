# SkillBridge platform upgrade

## Architecture audit

This upgrade preserves the current application stack:

- React and TypeScript client, hosted on Vercel.
- Express and TypeScript API, hosted on Render.
- Prisma schema and additive migrations for PostgreSQL on Neon.
- TanStack Query for client data fetching and PostgreSQL notifications/SSE for realtime events.
- Firebase Cloud Messaging for browser push; Firebase Admin credentials and device-token encryption remain server-side.

The repository already contains authentication, professional profiles, connections, posts and feeds, comments/reactions/bookmarks, direct messages, communities, marketplace pages, and notifications. Existing features are being extended in place. Post audience rules are enforced in server services, including block checks; the audience migration is already reflected in the current main branch.

Presence uses one database row per browser session. The client sends a heartbeat every 25 seconds, the API expires sessions after two minutes without a heartbeat, and a user remains online while any fresh session exists. The event-stream close handler is installed before database work begins. Production Neon currently contains the presence and push-delivery migration. A read-only production check during this phase found one fresh user session, so it did not demonstrate two accounts online simultaneously.

Push uses an authenticated device-registration API, encrypted FCM tokens, a PostgreSQL delivery queue, atomic delivery claims, and retry handling. Production Neon showed successful sends and skipped deliveries during the last 24 hours. That verifies API-side FCM acceptance for some notifications; it does not prove that a particular browser displayed them.

The audit found no API rate limits. Authentication endpoints now limit attempts by a short-lived HMAC of the submitted email or reset token; authenticated mutations share a per-account 120-request-per-minute ceiling. The limiter keeps bounded, process-local state and does not store identifiers in the database. It provides per-instance protection; a shared store is required before horizontal API scaling to make limits consistent across instances. Because production cookies are cross-site (`SameSite=None`), the API now also rejects browser mutation requests whose `Origin` differs from the configured frontend origin. Non-browser requests without an `Origin` remain supported.

The live Render service is on its Free plan and displays a warning that idle wake-up may take 50 seconds or more. A live SkillBridge tab showed API requests timing out after 10 seconds, which caused the feed and drafts to fail while the service was waking. The shared browser API timeout is now 70 seconds to tolerate that documented cold start. A paid Render plan would remove this specific free-instance sleep behavior, but no plan upgrade was made.

## Implemented in this phase

- Added a foreground Firebase `onMessage` listener so an alert can appear while SkillBridge is focused. Hidden or closed-page delivery remains handled by FCM and the service worker.
- Kept the sender name in the notification title and the message preview in its body. Text messages preserve their sent content; image and audio messages identify the attachment.
- Added tests for text, photo, and voice-message previews.
- Added authenticated, owner-scoped post draft list/create/update/delete/publish endpoints and client controls. Publishing claims and removes the draft in the same transaction as post creation.
- Added a draft schema migration. A read-only query on the production Neon branch confirmed `20261128130000_add_post_drafts` has a finished Prisma migration record.
- Added bounded rate limits to registration, login, password recovery, account appeals, and authenticated write requests. Responses use the shared API error format and include retry information.
- Added a server-side origin check for browser mutations, with unit coverage for allowed, rejected, safe-method, and non-browser cases.
- Added per-user mute controls to profile actions. Muted users’ posts and reposts are filtered from the main feed, and muted authors are omitted from post and comment search results.
- Added selected-person @mentions to posts, drafts, and comments, with in-app and background notifications that respect each recipient’s mention preference and post visibility.
- Stored selected mention targets in relational tables and linked their names to profiles in posts and comments; hashtag links now work in comments as well as posts.
- Added a Privacy & safety settings page where members can review and undo their blocks and mutes.
- Added a weekly trending-hashtag panel to Discover, ranked by distinct public posts and filtered through post visibility, blocks, and mutes.
- Added author-controlled post comments: authors can turn off new comments and replies while leaving the discussion readable; the API enforces the setting.
- Limited comment reply nesting to three levels in the interface and enforced the same depth limit in the API.
- Added published repost counts to post feed cards, including profile feeds and repost cards.
- Added session-only recent searches to global search, with a clear-history control.
- Added counts for posts shared directly with connections, alongside repost counts.
- Added paginated global search results with previous/next navigation across each searchable source.
- Added authenticated conversation message search with direct navigation to older matching messages.
- Made profile follower and following counts open paginated lists of visible profiles.
- Added moderator-managed community announcements that stay above regular discussions and notify group members when promoted.
- Added uploadable community cover images in the group directory and group header, editable by owners and moderators.
- Added public and invite-only private groups. Private discussions and member lists are available only to members; existing groups remain public.
- Added a profile completion guide that measures saved profile sections and links directly to the next incomplete section without requiring sensitive information.
- Improved profile pinning so pinned posts appear before recent posts with cursor pagination preserved, and clearly marked the pin in each post card.
- Expanded global search to include visible portfolio projects and skills, with skill results linking to the existing Discover filter and block/profile visibility checks applied.
- Comment, reply, and comment-mention notifications now carry the target comment and open its thread directly, including browser push links.
- Added Security & sessions settings to list unexpired login sessions and revoke individual or all other sessions without exposing token hashes.
- Added post link previews with server-side HTTPS, public-address, redirect, response-size, and timeout checks; previews show page metadata in the composer and feed.
  - Added persistent per-member post hiding. Hidden posts leave the feed and can be reviewed and restored from Privacy and safety settings.
- Added the additive `20261130160000_add_post_comment_controls` migration with a default that keeps existing posts open to comments.
- Added an authenticated `My connections` feed scope that includes the caller's own posts and posts by accepted connections.
- Increased the shared Axios timeout from 10 to 70 seconds so the first request can survive the Render Free instance's observed cold start.
- Replaced stale security notes that said HTTPS cookie settings and rate limiting were missing; the notes now describe implemented controls and remaining security work.

## Verification

- Server unit suite: 26 tests passed, including origin checks, rate-limit behavior, presence, push-queue, post-visibility, draft validation, and message-preview tests.
- Client production build: passed.
- Firebase worker tests: 2 passed.
- Targeted ESLint checks for the changed client files: passed.
- Production Neon returned `true` for the post-drafts migration status query.
- Render shows commit `129373b` deployed and live. The origin-check change is therefore deployed.
- No live multi-account presence test or real foreground/background/closed-browser push test has been completed. Those require separate authenticated sessions, a registered browser on each device, and a real message delivery after deployment.

## Deployment and next checks

1. Commit and push the client timeout change, then confirm its Vercel deployment.
2. With two separate signed-in accounts, verify online/offline transitions while minimizing, closing, and disconnecting a browser; allow the documented stale-session timeout when a close event cannot reach the API.
3. Send a real text, photo, and voice message to a registered device while the site is focused, hidden, and closed. Confirm one popup with the expected sender and body, and confirm that clicking it opens the conversation.
4. Exercise first-request loading after Render has been idle, and decide whether the Free plan's cold-start delay is acceptable for this production app.

Browser and operating-system support affect delivery after Chrome is fully closed. The application should report a delivery as verified only after the real-device checks above succeed.
