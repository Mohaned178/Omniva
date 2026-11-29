-- ── Recurrence, auto-roll and expiry (spec D55, D56, D58; GLOSSARY.md, Recurrence, Automatic change) ──

-- CreateEnum
CREATE TYPE "key_date_passing" AS ENUM ('next_occurrence', 'auto_roll', 'expiry');
-- CreateEnum
CREATE TYPE "automatic_change_kind" AS ENUM ('auto_roll', 'expiry');
-- AlterEnum
ALTER TYPE "activity_action" ADD VALUE 'rolled_forward';
ALTER TYPE "activity_action" ADD VALUE 'expired';
ALTER TYPE "activity_action" ADD VALUE 'undone';
-- AlterTable
ALTER TABLE "activity_entry" ADD COLUMN     "automatic_change_id" TEXT;
-- AlterTable
ALTER TABLE "key_date" ADD COLUMN     "minute_of_day" SMALLINT,
ADD COLUMN     "passing" "key_date_passing",
ADD COLUMN     "recurrence_rule" TEXT,
ADD COLUMN     "recurrence_starts_on" DATE,
ADD COLUMN     "time_zone" TEXT;
-- AlterTable
ALTER TABLE "record" ADD COLUMN     "is_auto_renewing" BOOLEAN,
ADD COLUMN     "recurrence_rule" TEXT,
ADD COLUMN     "recurrence_starts_on" DATE;
-- CreateTable
CREATE TABLE "automatic_change" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "field_key" TEXT NOT NULL,
    "occurs_on" DATE NOT NULL,
    "kind" "automatic_change_kind" NOT NULL,
    "rolled_to" DATE,
    "replaced_state" "lifecycle_state",
    "made_at" TIMESTAMP(3) NOT NULL,
    "undone_at" TIMESTAMP(3),
    CONSTRAINT "automatic_change_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "automatic_change_workspace_id_record_id_idx" ON "automatic_change"("workspace_id", "record_id");
-- CreateIndex
CREATE UNIQUE INDEX "automatic_change_once" ON "automatic_change"("record_id", "field_key", "occurs_on", "kind");
-- CreateIndex
CREATE INDEX "key_date_passing_date_idx" ON "key_date"("passing", "date");
-- AddForeignKey
ALTER TABLE "activity_entry" ADD CONSTRAINT "activity_entry_automatic_change_id_fkey" FOREIGN KEY ("automatic_change_id") REFERENCES "automatic_change"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "automatic_change" ADD CONSTRAINT "automatic_change_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "automatic_change" ADD CONSTRAINT "automatic_change_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A recurrence is its rule and the day it counts from, together or not at all; only an
-- Obligation, Task or Event repeats, and only an Obligation that repeats says whether it renews
-- automatically.
ALTER TABLE "record" ADD CONSTRAINT "record_recurrence_whole" CHECK (
    ("recurrence_rule" IS NULL) = ("recurrence_starts_on" IS NULL));
ALTER TABLE "record" ADD CONSTRAINT "record_recurrence_on_repeating_blocks" CHECK (
    "recurrence_rule" IS NULL OR "block" IN ('obligation', 'task', 'event'));
ALTER TABLE "record" ADD CONSTRAINT "record_auto_renewing_obligations" CHECK (
    ("is_auto_renewing" IS NOT NULL) = ("block" = 'obligation' AND "recurrence_rule" IS NOT NULL));

-- The Key-date collection copies its record's recurrence whole, and a Timed Event's time of day
-- comes with the time zone it is in.
ALTER TABLE "key_date" ADD CONSTRAINT "key_date_recurrence_whole" CHECK (
    ("recurrence_rule" IS NULL) = ("recurrence_starts_on" IS NULL));
ALTER TABLE "key_date" ADD CONSTRAINT "key_date_time_whole" CHECK (
    ("minute_of_day" IS NULL) = ("time_zone" IS NULL));
ALTER TABLE "key_date" ADD CONSTRAINT "key_date_minute_of_day_in_a_day" CHECK (
    "minute_of_day" BETWEEN 0 AND 1439);

-- An auto-roll records where it moved the date, onto a later day; an expiry the state it replaced.
ALTER TABLE "automatic_change" ADD CONSTRAINT "automatic_change_roll_has_target" CHECK (
    ("kind" = 'auto_roll') = ("rolled_to" IS NOT NULL));
ALTER TABLE "automatic_change" ADD CONSTRAINT "automatic_change_roll_moves_forward" CHECK (
    "rolled_to" IS NULL OR "rolled_to" > "occurs_on");
ALTER TABLE "automatic_change" ADD CONSTRAINT "automatic_change_expiry_has_state" CHECK (
    ("kind" = 'expiry') = ("replaced_state" IS NOT NULL));

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "automatic_change" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "automatic_change" FORCE ROW LEVEL SECURITY;
CREATE POLICY "automatic_change_isolation" ON "automatic_change"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));

-- The worker's minute check for passed Key dates names its task instead of a workspace and may
-- only read the Key-date collection, to learn which workspaces have dates that passed (ADR 0021).
-- It then deals with each workspace in a transaction scoped to it.
CREATE POLICY "key_date_find_passed" ON "key_date" FOR SELECT
    USING (current_setting('app.task', true) = 'automation.find-passed');
