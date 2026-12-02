-- ── Identity & Access: account security (spec A8–A17; GLOSSARY.md, Second factor, Passkey,
-- Recovery code, Second-factor reset, Security log) ──
--
-- two_factor and passkey are Better Auth's own tables, written by it outside any scope, like
-- session and user_credential: they hold no workspace's data and carry no policy. The
-- Security log and Second-factor resets are Omniva's own, a user's own in no workspace.

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "two_factor_enabled" BOOLEAN DEFAULT false;

-- CreateTable
CREATE TABLE "two_factor" (
    "id" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "backup_codes" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "verified" BOOLEAN DEFAULT true,
    "failed_verification_count" INTEGER DEFAULT 0,
    "locked_until" TIMESTAMP(3),

    CONSTRAINT "two_factor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "passkey" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "public_key" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "credential_id" TEXT NOT NULL,
    "counter" INTEGER NOT NULL,
    "device_type" TEXT NOT NULL,
    "backed_up" BOOLEAN NOT NULL,
    "transports" TEXT,
    "created_at" TIMESTAMP(3),
    "aaguid" TEXT,

    CONSTRAINT "passkey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_log_entry" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "device" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(6) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "security_log_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "second_factor_reset" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "confirmation_hash" TEXT,
    "cancellation_hash" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "completes_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "second_factor_reset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "two_factor_user_id_idx" ON "two_factor"("user_id");

-- CreateIndex
CREATE INDEX "passkey_user_id_idx" ON "passkey"("user_id");

-- CreateIndex
CREATE INDEX "passkey_credential_id_idx" ON "passkey"("credential_id");

-- CreateIndex
CREATE INDEX "security_log_entry_user_id_occurred_at_recorded_at_idx" ON "security_log_entry"("user_id", "occurred_at", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "second_factor_reset_confirmation_hash_key" ON "second_factor_reset"("confirmation_hash");

-- CreateIndex
CREATE UNIQUE INDEX "second_factor_reset_cancellation_hash_key" ON "second_factor_reset"("cancellation_hash");

-- CreateIndex
CREATE INDEX "second_factor_reset_user_id_idx" ON "second_factor_reset"("user_id");

-- AddForeignKey
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_log_entry" ADD CONSTRAINT "security_log_entry_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "second_factor_reset" ADD CONSTRAINT "second_factor_reset_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A user has at most one Second-factor reset under way.
CREATE UNIQUE INDEX "second_factor_reset_one_open" ON "second_factor_reset"("user_id")
    WHERE "cancelled_at" IS NULL AND "completed_at" IS NULL;
-- A reset waits only once its link is confirmed, and then knows when it completes and has a
-- link that cancels it.
ALTER TABLE "second_factor_reset" ADD CONSTRAINT "second_factor_reset_confirmed_or_waiting"
    CHECK (("confirmation_hash" IS NULL) = ("confirmed_at" IS NOT NULL)
       AND ("confirmed_at" IS NULL) = ("completes_at" IS NULL)
       AND ("confirmed_at" IS NULL) = ("cancellation_hash" IS NULL));

-- Both belong to a user, in no workspace: a transaction sees only the rows of the user it
-- names (ADR 0009).
ALTER TABLE "security_log_entry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "security_log_entry" FORCE ROW LEVEL SECURITY;
CREATE POLICY "security_log_entry_isolation" ON "security_log_entry"
    USING ("user_id" = current_setting('app.user_id', true))
    WITH CHECK ("user_id" = current_setting('app.user_id', true));

ALTER TABLE "second_factor_reset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "second_factor_reset" FORCE ROW LEVEL SECURITY;
CREATE POLICY "second_factor_reset_isolation" ON "second_factor_reset"
    USING ("user_id" = current_setting('app.user_id', true))
    WITH CHECK ("user_id" = current_setting('app.user_id', true));

-- A link in an email names no user, only its token. Omniva finds the reset it belongs to
-- through a task that may only read this table (ADR 0021), and then acts as that user.
CREATE POLICY "second_factor_reset_find_by_link" ON "second_factor_reset" FOR SELECT
    USING (current_setting('app.task', true) = 'second-factor-reset.find');
