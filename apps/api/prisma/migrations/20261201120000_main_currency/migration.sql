-- ── Main currency: the currency a workspace's totals are shown in (spec H4, story 41) ──

-- Null until the user chooses one: Omniva does not guess a currency, so nothing is converted
-- until then. The workspace table already has its row-level security policy.
ALTER TABLE "workspace" ADD COLUMN "main_currency" TEXT;
