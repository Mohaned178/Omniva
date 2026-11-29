-- CreateTable
CREATE TABLE "overview_area_card" (
    "workspace_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "module" "life_module" NOT NULL,
    "position" SMALLINT NOT NULL,
    "is_hidden" BOOLEAN NOT NULL,

    CONSTRAINT "overview_area_card_pkey" PRIMARY KEY ("workspace_id","user_id","module")
);

-- AddForeignKey
ALTER TABLE "overview_area_card" ADD CONSTRAINT "overview_area_card_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overview_area_card" ADD CONSTRAINT "overview_area_card_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security for the new workspace-owned table, as for the others (ADR 0009).
ALTER TABLE "overview_area_card" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "overview_area_card" FORCE ROW LEVEL SECURITY;
CREATE POLICY "overview_area_card_isolation" ON "overview_area_card"
    USING ("workspace_id" = current_setting('app.workspace_id', true))
    WITH CHECK ("workspace_id" = current_setting('app.workspace_id', true));
