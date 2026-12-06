-- ── Capture & Ingestion: suggestions about Captures and duplicates (spec F75, F76) ──

-- What Omniva suggests about a Capture, found by the worker. The user confirms or dismisses it;
-- nothing in a row acts until they do.
CREATE TABLE "capture_suggestion" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "capture_id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "record_id" TEXT,
    "other_capture_id" TEXT,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "capture_suggestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "capture_suggestion_workspace_id_capture_id_idx" ON "capture_suggestion"("workspace_id", "capture_id");

ALTER TABLE "capture_suggestion" ADD CONSTRAINT "capture_suggestion_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "capture_suggestion" ADD CONSTRAINT "capture_suggestion_capture_id_fkey" FOREIGN KEY ("capture_id") REFERENCES "capture"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "capture_suggestion" ADD CONSTRAINT "capture_suggestion_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "capture_suggestion" ADD CONSTRAINT "capture_suggestion_other_capture_id_fkey" FOREIGN KEY ("other_capture_id") REFERENCES "capture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The worker may run a job twice: the same rule saying the same thing about the same target
-- is one suggestion, never two.
CREATE UNIQUE INDEX "capture_suggestion_once" ON "capture_suggestion"("capture_id", "rule_id", "kind", (COALESCE("record_id", "other_capture_id", '')));

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "capture_suggestion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "capture_suggestion" FORCE ROW LEVEL SECURITY;
CREATE POLICY "capture_suggestion_isolation" ON "capture_suggestion"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
