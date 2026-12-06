-- ── Full export and Calendar feed (spec L137, L138) ──

-- A workspace's Calendar feed: its secret link and how much its entries say. No row means no
-- feed, which is how every workspace starts; turning the feed off deletes the row.
CREATE TABLE "calendar_feed" (
    "workspace_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "shows_full_titles" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_feed_pkey" PRIMARY KEY ("workspace_id")
);
CREATE UNIQUE INDEX "calendar_feed_token_key" ON "calendar_feed"("token");
ALTER TABLE "calendar_feed" ADD CONSTRAINT "calendar_feed_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "calendar_feed" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "calendar_feed" FORCE ROW LEVEL SECURITY;
CREATE POLICY "calendar_feed_isolation" ON "calendar_feed"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
-- The feed's address names no workspace: whoever opens it is found by the secret in it, by this
-- task only, which then reads the workspace's dates in a transaction scoped to it (ADR 0021).
CREATE POLICY "calendar_feed_find" ON "calendar_feed" FOR SELECT
    USING (current_setting('app.task', true) = 'calendar-feed.find');

CREATE TYPE "full_export_status" AS ENUM ('preparing', 'ready');

-- A Full export. The object key is chosen when the row is made, so a job delivered twice
-- overwrites the same object rather than leaving another behind (ADR 0012).
CREATE TABLE "full_export" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "requested_by" TEXT NOT NULL,
    "status" "full_export_status" NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "ready_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "object_key" TEXT NOT NULL,
    "size_bytes" INTEGER,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "full_export_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "full_export_object_key_key" ON "full_export"("object_key");
CREATE INDEX "full_export_workspace_id_requested_at_idx" ON "full_export"("workspace_id", "requested_at");
ALTER TABLE "full_export" ADD CONSTRAINT "full_export_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "full_export" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "full_export" FORCE ROW LEVEL SECURITY;
CREATE POLICY "full_export_isolation" ON "full_export"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
-- The worker's sweep for exports past their time reads every workspace's, by this task only,
-- and then removes each ZIP in a transaction scoped to its own workspace (ADR 0021).
CREATE POLICY "full_export_find_expired" ON "full_export" FOR SELECT
    USING (current_setting('app.task', true) = 'full-exports.find-expired');
