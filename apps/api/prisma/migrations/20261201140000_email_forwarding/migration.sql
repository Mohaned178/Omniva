-- ── Capture & Ingestion: email forwarding (spec F71–F74; GLOSSARY.md, Forwarding address) ──

-- A user's private forwarding address: a random token, replaced to change the address.
CREATE TABLE "forwarding_address" (
    "user_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "forwarding_address_pkey" PRIMARY KEY ("user_id")
);
CREATE UNIQUE INDEX "forwarding_address_token_key" ON "forwarding_address"("token");
ALTER TABLE "forwarding_address" ADD CONSTRAINT "forwarding_address_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The extra addresses a user forwards from; mail from one is accepted once it is verified.
CREATE TABLE "forwarding_sender" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "verification_hash" TEXT,
    "verified_at" TIMESTAMP(3),
    "requested_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "forwarding_sender_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "forwarding_sender_verification_hash_key" ON "forwarding_sender"("verification_hash");
CREATE UNIQUE INDEX "forwarding_sender_once" ON "forwarding_sender"("user_id", "address");
ALTER TABLE "forwarding_sender" ADD CONSTRAINT "forwarding_sender_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A sender is verified or waiting for its link, never both.
ALTER TABLE "forwarding_sender" ADD CONSTRAINT "forwarding_sender_verified_or_waiting" CHECK (("verified_at" IS NULL) = ("verification_hash" IS NOT NULL));
ALTER TABLE "forwarding_sender" ADD CONSTRAINT "forwarding_sender_address_lower_case" CHECK ("address" = lower("address"));

-- Both belong to a user, in no workspace: a transaction sees only the rows of the user it
-- names (ADR 0009).
ALTER TABLE "forwarding_address" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "forwarding_address" FORCE ROW LEVEL SECURITY;
CREATE POLICY "forwarding_address_isolation" ON "forwarding_address"
    USING ("user_id" = current_setting('app.user_id', true))
    WITH CHECK ("user_id" = current_setting('app.user_id', true));

ALTER TABLE "forwarding_sender" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "forwarding_sender" FORCE ROW LEVEL SECURITY;
CREATE POLICY "forwarding_sender_isolation" ON "forwarding_sender"
    USING ("user_id" = current_setting('app.user_id', true))
    WITH CHECK ("user_id" = current_setting('app.user_id', true));

-- An inbound email names no user, only the address it was sent to. Omniva's intake finds the
-- user by that address, and which senders they have verified, through a task that may only
-- read these two tables (ADR 0021). It never sees a sender still waiting for its link.
CREATE POLICY "forwarding_address_email_intake" ON "forwarding_address" FOR SELECT
    USING (current_setting('app.task', true) = 'email-intake.find');
CREATE POLICY "forwarding_sender_email_intake" ON "forwarding_sender" FOR SELECT
    USING (current_setting('app.task', true) = 'email-intake.find' AND "verified_at" IS NOT NULL);

-- A forwarded email becomes a Capture; the message's own id keeps a delivery the provider
-- repeats from making a second one.
ALTER TABLE "capture" ADD COLUMN "email_message_id" TEXT;
ALTER TABLE "capture" ADD COLUMN "email_sender" TEXT;
ALTER TABLE "capture" ADD COLUMN "email_subject" TEXT;
CREATE UNIQUE INDEX "capture_email_message_once" ON "capture"("workspace_id", "email_message_id") WHERE "email_message_id" IS NOT NULL;

-- Rate limits fall back to PostgreSQL while Redis is away (ADR 0020). The keys are hashes, so
-- the table holds nothing of anyone's: no workspace, no user and no address, and no policy.
CREATE TABLE "rate_limit_window" (
    "key" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "hits" INTEGER NOT NULL,

    CONSTRAINT "rate_limit_window_pkey" PRIMARY KEY ("key", "window_start")
);
CREATE INDEX "rate_limit_window_window_start_idx" ON "rate_limit_window"("window_start");
