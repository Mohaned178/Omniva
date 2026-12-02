-- ── Per-workspace encryption: Workspace keys and Sensitive fields (spec H1 91, M142; ADR 0013) ──

-- A workspace's key, kept only wrapped by the master key in the key service. Crypto-shredding
-- empties it and records when, so a shredded key is never made again.
CREATE TABLE "workspace_key" (
    "workspace_id" TEXT NOT NULL,
    "wrapped_key" BYTEA,
    "created_at" TIMESTAMP(3) NOT NULL,
    "shredded_at" TIMESTAMP(3),

    CONSTRAINT "workspace_key_pkey" PRIMARY KEY ("workspace_id")
);

-- AddForeignKey
ALTER TABLE "workspace_key" ADD CONSTRAINT "workspace_key_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A key is either kept or shredded, never both or neither.
ALTER TABLE "workspace_key" ADD CONSTRAINT "workspace_key_kept_or_shredded" CHECK (("wrapped_key" IS NULL) = ("shredded_at" IS NOT NULL));

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "workspace_key" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_key" FORCE ROW LEVEL SECURITY;
CREATE POLICY "workspace_key_isolation" ON "workspace_key"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));

-- A record's Sensitive fields, encrypted together; never in "fields", which search reads.
ALTER TABLE "record" ADD COLUMN "sealed_fields" BYTEA;
