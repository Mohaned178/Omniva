-- ── Search: smart views, the searches a member saves (spec I129) ──

-- A saved question, never its answer: running it asks the records as they are now. The search
-- itself reads records, links and Captures in place and stores nothing (ADR 0008).
CREATE TABLE "smart_view" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "query" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "smart_view_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "smart_view_workspace_id_user_id_created_at_idx" ON "smart_view"("workspace_id", "user_id", "created_at");

ALTER TABLE "smart_view" ADD CONSTRAINT "smart_view_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "smart_view" ADD CONSTRAINT "smart_view_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "smart_view" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "smart_view" FORCE ROW LEVEL SECURITY;
CREATE POLICY "smart_view_isolation" ON "smart_view"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
