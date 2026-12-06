-- ── Product events (GLOSSARY.md, Product event; spec, Measurement) ──────────────────────────

-- What happened, by whom by random id, and fixed names only: never anything a user wrote.
CREATE TABLE "product_event" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "user_id" TEXT,
    "record_id" TEXT,
    "other_record_id" TEXT,
    "file_id" TEXT,
    "detail" TEXT,
    "once_key" TEXT,

    CONSTRAINT "product_event_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "product_event_once" ON "product_event"("once_key");
CREATE INDEX "product_event_name_occurred_at_idx" ON "product_event"("name", "occurred_at");
-- A user's events go with their account, and an event about a record or a file goes with it,
-- however it is deleted, so a deletion leaves nothing of what was deleted (ADR 0004).
ALTER TABLE "product_event" ADD CONSTRAINT "product_event_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_event" ADD CONSTRAINT "product_event_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_event" ADD CONSTRAINT "product_event_other_record_id_fkey" FOREIGN KEY ("other_record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_event" ADD CONSTRAINT "product_event_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "stored_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "product_event_record_id_idx" ON "product_event"("record_id");
CREATE INDEX "product_event_other_record_id_idx" ON "product_event"("other_record_id");
CREATE INDEX "product_event_file_id_idx" ON "product_event"("file_id");

-- The application may only add events, each by the user its transaction acts for or by no one;
-- it can never read them back. Only the measurement role reads them, to report on M8.
ALTER TABLE "product_event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_event" FORCE ROW LEVEL SECURITY;
CREATE POLICY "product_event_note" ON "product_event" FOR INSERT TO "omniva_app"
    WITH CHECK ("user_id" IS NULL OR "user_id" = current_setting('app.user_id', true));

-- ── Page views of the public website, counted without cookies (spec, Measurement) ─────────

-- One count per public page per day: no visitor, address or device is kept, so it is no one's data.
CREATE TABLE "page_view_day" (
    "day" DATE NOT NULL,
    "page" TEXT NOT NULL,
    "views" INTEGER NOT NULL,

    CONSTRAINT "page_view_day_pkey" PRIMARY KEY ("day", "page")
);

-- ── The role that reports on measurement ──────────────────────────────────────────────────
-- The measurement report switches to it, so it can read the counts and the Product events and
-- nothing else: no record, no user, no workspace.

DO $$
BEGIN
    CREATE ROLE "omniva_measurement" NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
EXCEPTION
    -- Roles belong to the whole server: another database on it may have created it already.
    WHEN duplicate_object THEN NULL;
END
$$;
GRANT "omniva_measurement" TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO "omniva_measurement";
GRANT SELECT ON "product_event", "page_view_day" TO "omniva_measurement";
CREATE POLICY "product_event_measure" ON "product_event" FOR SELECT TO "omniva_measurement"
    USING (true);

-- ── Email delivery failures, counted for the spike alert (spec, Operations) ──────────────

-- When an email failed, and nothing else: no address, user or message, so it is no one's data.
CREATE TABLE "email_delivery_failure" (
    "id" TEXT NOT NULL,
    "failed_at" TIMESTAMP(3) NOT NULL,
    "email_key" TEXT,

    CONSTRAINT "email_delivery_failure_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "email_delivery_failure_failed_at_idx" ON "email_delivery_failure"("failed_at");
-- Which email failed, so one email counts once however often it fails or is reported.
CREATE UNIQUE INDEX "email_delivery_failure_email_key_key" ON "email_delivery_failure"("email_key");

-- ── Late reminders (GLOSSARY.md, Late reminder) ───────────────────────────────────────────

-- When a due notice was scheduled: one scheduled during its own day is due from then, not from
-- the start of the day. Null for notices scheduled before this column existed.
ALTER TABLE "reminder_notice" ADD COLUMN "scheduled_at" TIMESTAMP(3);
