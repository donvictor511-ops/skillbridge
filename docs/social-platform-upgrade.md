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

## Implemented in this phase

- Added a foreground Firebase `onMessage` listener so an alert can appear while SkillBridge is focused. Hidden or closed-page delivery remains handled by FCM and the service worker.
- Kept the sender name in the notification title and the message preview in its body. Text messages preserve their sent content; image and audio messages identify the attachment.
- Added tests for text, photo, and voice-message previews.
- Added authenticated, owner-scoped post draft list/create/update/delete/publish endpoints and client controls. Publishing claims and removes the draft in the same transaction as post creation.
- Added a draft schema migration. It is not yet applied to Neon and the feature must not be considered live until that migration is deployed.
- Added bounded rate limits to registration, login, password recovery, account appeals, and authenticated write requests. Responses use the shared API error format and include retry information.
- Added a server-side origin check for browser mutations, with unit coverage for allowed, rejected, safe-method, and non-browser cases.
- Replaced stale security notes that said HTTPS cookie settings and rate limiting were missing; the notes now describe implemented controls and remaining security work.

## Verification

- Server unit suite: 26 tests passed, including origin checks, rate-limit behavior, presence, push-queue, post-visibility, draft validation, and message-preview tests.
- Client production build: passed.
- Firebase worker tests: 2 passed.
- Targeted ESLint checks for the changed client files: passed.
- No live multi-account presence test or real foreground/background/closed-browser push test has been completed. Those require separate authenticated sessions, a registered browser on each device, and a real message delivery after deployment.

## Deployment and next checks

1. Commit and push the reviewed code.
2. Apply `20261128130000_add_post_drafts` to the production Neon database through the API deployment's migration command before using draft endpoints. The local `server/.env` points to localhost; do not use it as the production migration target. The last local `prisma migrate status` showed localhost was up to date; that does not verify Neon.
3. Deploy the API on Render and client on Vercel.
4. With two separate signed-in accounts, verify online/offline transitions while minimizing, closing, and disconnecting a browser; allow the documented stale-session timeout when a close event cannot reach the API.
5. Send a real text, photo, and voice message to a registered device while the site is focused, hidden, and closed. Confirm one popup with the expected sender and body, and confirm that clicking it opens the conversation.

Browser and operating-system support affect delivery after Chrome is fully closed. The application should report a delivery as verified only after the real-device checks above succeed.
