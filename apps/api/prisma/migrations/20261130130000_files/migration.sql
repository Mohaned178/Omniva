-- ── Files: uploaded files kept in object storage, scanned before they become available (spec H1, D5) ──

-- A stored file attached to a record is a change to that record on its timeline. Nothing in
-- this migration uses the new value, so it is safe in the same transaction.
ALTER TYPE "activity_action" ADD VALUE 'file_attached';

-- CreateEnum
CREATE TYPE "file_status" AS ENUM ('scanning', 'available', 'infected');

-- CreateTable
CREATE TABLE "stored_file" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "record_id" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "preview_type" TEXT,
    "size_bytes" INTEGER NOT NULL,
    "status" "file_status" NOT NULL,
    "object_key" TEXT NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL,
    "scanned_at" TIMESTAMP(3),

    CONSTRAINT "stored_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stored_file_object_key_key" ON "stored_file"("object_key");

-- CreateIndex
CREATE INDEX "stored_file_workspace_id_record_id_idx" ON "stored_file"("workspace_id", "record_id");

-- AddForeignKey
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A file is previewable only once the scan has let it through.
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_preview_only_when_available" CHECK ("preview_type" IS NULL OR "status" = 'available');
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_size_not_negative" CHECK ("size_bytes" >= 0);

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "stored_file" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stored_file" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stored_file_isolation" ON "stored_file"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
