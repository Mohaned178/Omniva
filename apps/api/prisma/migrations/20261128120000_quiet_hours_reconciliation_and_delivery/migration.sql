-- ── Workspace settings: the time zone reminders count days in, and quiet hours (spec D41, D50) ──

-- Null until the user chooses one; days are counted in UTC until then.
ALTER TABLE "workspace" ADD COLUMN "time_zone" TEXT;
-- Minutes after local midnight; quiet from 22:00 to 07:00 unless the user chooses otherwise.
ALTER TABLE "workspace" ADD COLUMN "quiet_hours_starts_at" SMALLINT DEFAULT 1320;
ALTER TABLE "workspace" ADD COLUMN "quiet_hours_ends_at" SMALLINT DEFAULT 420;

-- Quiet hours are kept whole or not at all, within one day, and end at another minute than they start.
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_quiet_hours_whole" CHECK (
    ("quiet_hours_starts_at" IS NULL) = ("quiet_hours_ends_at" IS NULL));
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_quiet_hours_in_a_day" CHECK (
    "quiet_hours_starts_at" BETWEEN 0 AND 1439 AND "quiet_hours_ends_at" BETWEEN 0 AND 1439
    AND "quiet_hours_starts_at" <> "quiet_hours_ends_at");

-- ── Daily reconciliation of the reminder schedule (ADR 0012) ──

-- It names its task instead of a workspace and may only read which workspaces exist, by id; it
-- then reconciles each in a transaction scoped to that workspace (ADR 0021).
CREATE POLICY "workspace_reconcile" ON "workspace" FOR SELECT
    USING (current_setting('app.task', true) = 'reminders.reconcile');

-- ── Email delivery outcomes, tracked and shown to the user (spec D53) ──

-- A reminder email the mail server refused for good is not tried again; the reminder stays in the app.
ALTER TABLE "reminder_delivery" ADD COLUMN "email_refused_at" TIMESTAMP(3);
ALTER TABLE "reminder_delivery" ADD CONSTRAINT "reminder_delivery_emailed_or_refused" CHECK (
    "emailed_at" IS NULL OR "email_refused_at" IS NULL);

CREATE TYPE "delivery_problem_kind" AS ENUM ('refused', 'bounced');

-- Emails to a user's address that are not getting through (GLOSSARY.md, Delivery problem).
CREATE TABLE "delivery_problem" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "kind" "delivery_problem_kind" NOT NULL,
    "first_failed_at" TIMESTAMP(3) NOT NULL,
    "last_failed_at" TIMESTAMP(3) NOT NULL,
    "failures" INTEGER NOT NULL,

    CONSTRAINT "delivery_problem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "delivery_problem_once" ON "delivery_problem"("user_id", "address");
ALTER TABLE "delivery_problem" ADD CONSTRAINT "delivery_problem_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delivery_problem" ADD CONSTRAINT "delivery_problem_failures_positive" CHECK ("failures" >= 1);

-- A user's own, in no workspace: a transaction sees only the rows of the user it names (ADR 0009).
ALTER TABLE "delivery_problem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "delivery_problem" FORCE ROW LEVEL SECURITY;
CREATE POLICY "delivery_problem_isolation" ON "delivery_problem"
    USING ("user_id" = current_setting('app.user_id', true))
    WITH CHECK ("user_id" = current_setting('app.user_id', true));
