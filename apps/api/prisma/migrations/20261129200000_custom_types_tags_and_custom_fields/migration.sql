-- ── Custom Types, tags and custom fields (spec C31–C33) ──────────────────────────────────

-- The general fallback area, for custom Types that fit none of the twelve modules. Nothing
-- in this migration uses the new value, so it is safe in the same transaction.
ALTER TYPE "life_module" ADD VALUE 'general';

-- Tags and custom fields on every record, apart from the fields its Type defines.
ALTER TABLE "record" ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "record" ADD COLUMN "custom_fields" JSONB NOT NULL DEFAULT '[]';
UPDATE "record" SET "tags" = ARRAY[]::TEXT[];
ALTER TABLE "record" ALTER COLUMN "tags" SET NOT NULL;

-- CreateIndex
CREATE INDEX "record_tags_idx" ON "record" USING GIN ("tags");

-- CreateTable
CREATE TABLE "custom_type" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "definition" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_type_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "custom_type_workspace_id_key_key" ON "custom_type"("workspace_id", "key");

-- AddForeignKey
ALTER TABLE "custom_type" ADD CONSTRAINT "custom_type_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "custom_type" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "custom_type" FORCE ROW LEVEL SECURITY;
CREATE POLICY "custom_type_isolation" ON "custom_type"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
