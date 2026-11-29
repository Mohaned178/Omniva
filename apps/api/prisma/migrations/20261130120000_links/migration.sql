-- ── Links between records (spec G78–G81) ─────────────────────────────────────────────────

-- What the Activity Timeline says of a link made or removed. Nothing in this migration uses
-- the new values, so they are safe in the same transaction.
ALTER TYPE "activity_action" ADD VALUE 'linked';
ALTER TYPE "activity_action" ADD VALUE 'unlinked';

-- CreateEnum
CREATE TYPE "relationship" AS ENUM ('attached_to', 'costs', 'covers', 'maintains', 'located_at', 'replaces', 'involves', 'part_of', 'related_to');

-- The target of the composite keys below: a link names its records together with its workspace.
CREATE UNIQUE INDEX "record_workspace_id_id_key" ON "record"("workspace_id", "id");

-- CreateTable
CREATE TABLE "link" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "from_record_id" TEXT NOT NULL,
    "to_record_id" TEXT NOT NULL,
    "relationship" "relationship" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "link_pkey" PRIMARY KEY ("id"),
    -- A record is not linked to itself.
    CONSTRAINT "link_ends_differ" CHECK ("from_record_id" <> "to_record_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "link_workspace_id_from_record_id_to_record_id_relationship_key" ON "link"("workspace_id", "from_record_id", "to_record_id", "relationship");

-- CreateIndex
CREATE INDEX "link_workspace_id_to_record_id_idx" ON "link"("workspace_id", "to_record_id");

-- AddForeignKey
ALTER TABLE "link" ADD CONSTRAINT "link_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Both ends are keyed with the workspace, so the data itself refuses a link across workspaces.
-- Deleting a record that still has links is refused (NO ACTION): nothing cascades silently.
ALTER TABLE "link" ADD CONSTRAINT "link_workspace_id_from_record_id_fkey" FOREIGN KEY ("workspace_id", "from_record_id") REFERENCES "record"("workspace_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link" ADD CONSTRAINT "link_workspace_id_to_record_id_fkey" FOREIGN KEY ("workspace_id", "to_record_id") REFERENCES "record"("workspace_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "link" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "link" FORCE ROW LEVEL SECURITY;
CREATE POLICY "link_isolation" ON "link"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
