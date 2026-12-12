-- ── Cover photo: one of a record's own image files shown as its header picture (spec story 148) ──

-- Null until the user chooses one. The record and stored_file tables already have their
-- row-level security policies, which cover the new column.
ALTER TABLE "record" ADD COLUMN "cover_file_id" TEXT;

-- The target of the composite key below, which keeps a Cover photo inside one workspace.
CREATE UNIQUE INDEX "stored_file_workspace_id_id_key" ON "stored_file"("workspace_id", "id");

-- A file deleted from under a record only takes the record's cover away: the column list leaves
-- workspace_id, which the record needs, alone (PostgreSQL 15 and later).
ALTER TABLE "record" ADD CONSTRAINT "record_workspace_id_cover_file_id_fkey" FOREIGN KEY ("workspace_id", "cover_file_id") REFERENCES "stored_file"("workspace_id", "id") ON DELETE SET NULL ("cover_file_id") ON UPDATE CASCADE;
