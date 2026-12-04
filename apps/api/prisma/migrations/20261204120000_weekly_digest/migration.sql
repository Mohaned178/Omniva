-- ── Weekly digest: how the user has it, and each digest sent (spec E59–E64, F77) ──

CREATE TYPE "digest_cadence" AS ENUM ('weekly', 'fortnightly', 'monthly');

-- Weekly, with connection suggestions and the quiet-week line on, until the user chooses.
ALTER TABLE "workspace" ADD COLUMN "digest_cadence" "digest_cadence" NOT NULL DEFAULT 'weekly';
ALTER TABLE "workspace" ADD COLUMN "digest_suggests_connections" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "workspace" ADD COLUMN "digest_says_when_quiet" BOOLEAN NOT NULL DEFAULT true;

-- The worker's check for due digests reads the settings of every workspace, by this task only,
-- and then builds each digest in a transaction scoped to its own workspace (ADR 0021).
CREATE POLICY "workspace_find_due_digests" ON "workspace" FOR SELECT
    USING (current_setting('app.task', true) = 'digests.find-due');

-- A digest is recorded under the digest day it is for, so a retry never sends it twice and a
-- check never skips it (ADR 0012). It holds references to records, never their content, so a
-- record deleted since leaves nothing of itself here (ADR 0004).
CREATE TABLE "digest" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "due_on" DATE NOT NULL,
    "cadence" "digest_cadence" NOT NULL,
    "entries" JSONB NOT NULL,
    -- A quiet week the user asked not to hear about: recorded so it is not worked out again.
    "is_suppressed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,
    "emailed_at" TIMESTAMP(3),
    "email_refused_at" TIMESTAMP(3),

    CONSTRAINT "digest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "digest_once" ON "digest"("workspace_id", "due_on");
ALTER TABLE "digest" ADD CONSTRAINT "digest_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "digest" ADD CONSTRAINT "digest_emailed_or_refused" CHECK (
    "emailed_at" IS NULL OR "email_refused_at" IS NULL);

ALTER TABLE "digest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "digest" FORCE ROW LEVEL SECURITY;
CREATE POLICY "digest_isolation" ON "digest"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
