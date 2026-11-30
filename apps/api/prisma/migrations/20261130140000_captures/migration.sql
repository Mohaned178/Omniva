-- ── Capture & Ingestion: raw input waiting in the Inbox until it is sorted (ADR 0005, spec F) ──

-- CreateTable
CREATE TABLE "capture" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "captured_by" TEXT NOT NULL,
    "text" TEXT,
    "hint_record_id" TEXT,
    "date_hint" TEXT,
    "captured_at" TIMESTAMP(3) NOT NULL,
    "sorted_at" TIMESTAMP(3),
    "sorted_record_id" TEXT,

    CONSTRAINT "capture_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "capture_workspace_id_sorted_at_captured_at_idx" ON "capture"("workspace_id", "sorted_at", "captured_at");

-- AddForeignKey
ALTER TABLE "capture" ADD CONSTRAINT "capture_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "capture" ADD CONSTRAINT "capture_hint_record_id_fkey" FOREIGN KEY ("hint_record_id") REFERENCES "record"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "capture" ADD CONSTRAINT "capture_sorted_record_id_fkey" FOREIGN KEY ("sorted_record_id") REFERENCES "record"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A capture that became a record was sorted, and a date hint is a day or a month, nothing more.
ALTER TABLE "capture" ADD CONSTRAINT "capture_record_only_when_sorted" CHECK ("sorted_record_id" IS NULL OR "sorted_at" IS NOT NULL);
ALTER TABLE "capture" ADD CONSTRAINT "capture_date_hint_shape" CHECK ("date_hint" IS NULL OR "date_hint" ~ '^[0-9]{4}-[0-9]{2}(-[0-9]{2})?$');

-- A stored file waits in a capture until the capture is sorted; it is never in a capture and
-- attached to a record at once.
ALTER TABLE "stored_file" ADD COLUMN "capture_id" TEXT;
CREATE INDEX "stored_file_capture_id_idx" ON "stored_file"("capture_id");
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_capture_id_fkey" FOREIGN KEY ("capture_id") REFERENCES "capture"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_capture_or_record" CHECK ("capture_id" IS NULL OR "record_id" IS NULL);

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "capture" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "capture" FORCE ROW LEVEL SECURITY;
CREATE POLICY "capture_isolation" ON "capture"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
