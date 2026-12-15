-- ── A Task made to find a missing Key date knows which date it finds (spec story 44) ──

-- Null for every other record. The record table already has its row-level security policy,
-- which covers the new columns.
ALTER TABLE "record" ADD COLUMN "finds_record_id" TEXT,
ADD COLUMN "finds_field_key" TEXT;

CREATE INDEX "record_finds_record_id_idx" ON "record"("finds_record_id");

-- A record deleted from under such a Task only takes the Task's pointer away: the column list
-- leaves workspace_id, which the Task needs, alone (PostgreSQL 15 and later). The composite key
-- keeps the pointer inside one workspace.
ALTER TABLE "record" ADD CONSTRAINT "record_workspace_id_finds_record_id_fkey" FOREIGN KEY ("workspace_id", "finds_record_id") REFERENCES "record"("workspace_id", "id") ON DELETE SET NULL ("finds_record_id") ON UPDATE CASCADE;
