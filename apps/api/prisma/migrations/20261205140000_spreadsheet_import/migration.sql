-- ── Spreadsheet import (spec L136) ──────────────────────────────────────────────────────

-- What the Activity Timeline says of an import and of its undoing. Nothing in this migration
-- uses the new values, so they are safe in the same transaction.
ALTER TYPE "activity_action" ADD VALUE 'imported';
ALTER TYPE "activity_action" ADD VALUE 'import_undone';

-- CreateTable: the records one import made, kept together so they can be undone together.
CREATE TABLE "import_batch" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "type_key" TEXT NOT NULL,
    -- Sent with the import, so sending it twice makes one batch (ADR 0012).
    "idempotency_key" TEXT NOT NULL,
    "record_count" INTEGER NOT NULL,
    "skipped_count" INTEGER NOT NULL,
    "imported_at" TIMESTAMP(3) NOT NULL,
    "undone_at" TIMESTAMP(3),

    CONSTRAINT "import_batch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "import_batch_workspace_id_idempotency_key_key" ON "import_batch"("workspace_id", "idempotency_key");

-- CreateTable: which records a batch made. Deleting a record, or the batch, drops the row.
CREATE TABLE "import_batch_record" (
    "import_batch_id" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,

    CONSTRAINT "import_batch_record_pkey" PRIMARY KEY ("import_batch_id", "record_id")
);

-- CreateIndex
CREATE INDEX "import_batch_record_record_id_idx" ON "import_batch_record"("record_id");

-- AddColumn: the batch an Activity Timeline entry for an import is about; such an entry names
-- no record.
ALTER TABLE "activity_entry" ADD COLUMN "import_batch_id" TEXT;

-- AddForeignKey
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batch_record" ADD CONSTRAINT "import_batch_record_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batch_record" ADD CONSTRAINT "import_batch_record_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batch_record" ADD CONSTRAINT "import_batch_record_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_entry" ADD CONSTRAINT "activity_entry_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for the new workspace-owned tables, as for the others (ADR 0009).
ALTER TABLE "import_batch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "import_batch" FORCE ROW LEVEL SECURITY;
CREATE POLICY "import_batch_isolation" ON "import_batch"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));

ALTER TABLE "import_batch_record" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "import_batch_record" FORCE ROW LEVEL SECURITY;
CREATE POLICY "import_batch_record_isolation" ON "import_batch_record"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
