# SkillBridge Security Notes

This document records protections present in the current code and gaps that still need an explicit review. It is not a certification or a claim that every production setting has been checked.

## Implemented protections

- Passwords are hashed before storage; session cookies are `HttpOnly` and use `Secure` in production.
- Production cookies use `SameSite=None` because the Vercel frontend and Render API are cross-site. The API CORS policy permits only the configured frontend origin and credentials.
- Protected routes resolve the session on the server, reject suspended accounts, and derive ownership from the authenticated user.
- Login, registration, password reset, and account appeals have bounded attempt limits. Authenticated non-read requests have a per-account write limit. Identifiers used by the auth limiter are HMACed rather than retained as raw email addresses or reset tokens.
- Cookie-authenticated browser mutations reject an `Origin` that differs from the configured frontend origin. Requests without an `Origin` remain available for non-browser API clients; keep those clients' credentials protected.
- Rate-limit buckets are bounded in memory and local to one API process. Limits are not coordinated across Render instances or restarts; add a shared store before horizontal scaling.
- Request JSON bodies have a 10 KB limit, user-supplied strings reject null characters, and CORS does not allow arbitrary origins.
- Password reset uses a generic response to avoid revealing whether an email is registered. OAuth sign-in rejects provider identities whose email is not verified.
- Profile visibility is checked on the server. Private-profile responses omit sensitive fields and use `Cache-Control: private, no-store`.
- Push device tokens are tied to the authenticated account, encrypted at rest, and not returned to the browser after registration. Firebase Admin credentials stay server-side.

## Remaining security work

- Add integration tests for the origin guard through representative authenticated endpoints, including login/logout and uploads. The current unit tests cover the origin decision function; they do not exercise a live HTTP request.
- Add multi-factor authentication and a first-party email-verification flow for password-based accounts.
- Use a shared rate-limit store before running multiple API instances; monitor abuse and tune thresholds from production telemetry.
- Review all upload paths, moderation/admin actions, OAuth redirect configuration, secrets rotation, dependency advisories, backups, and production environment access as a separate deployment audit.
- Add broad automated security tests and operational alerting. Existing unit and privacy checks cover selected behaviors only.

## Production review checklist

- Confirm Render and Vercel use HTTPS and the intended production origins.
- Confirm secrets exist only in the appropriate provider environment and are not printed in logs or committed files.
- Confirm database migrations are applied to Neon, least-privilege access is used, and backups/restore are available.
- Test authentication, authorization, private profile behavior, account restrictions, and notification device ownership using separate accounts.

Report a control as production-verified only after checking the live configuration or exercising it against the deployed services.
