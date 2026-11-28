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
