ALTER TABLE "profiles"
  ADD COLUMN "connection_requests_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN "messages_from_connections_only" BOOLEAN NOT NULL DEFAULT FALSE;
