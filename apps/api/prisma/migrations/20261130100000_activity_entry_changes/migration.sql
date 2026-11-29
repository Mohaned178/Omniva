-- AlterTable: what each change altered, before and after, for a record's own history.
ALTER TABLE "activity_entry" ADD COLUMN "changes" JSONB NOT NULL DEFAULT '[]';

-- Deleting a record takes its before and after with it: the entry stays only as the fact that
-- a record was changed, with no content (ADR 0004).
CREATE FUNCTION "clear_activity_changes_of_deleted_record"() RETURNS trigger AS $$
BEGIN
    UPDATE "activity_entry" SET "changes" = '[]' WHERE "record_id" = OLD."id";
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "record_deleted_clears_activity_changes"
    BEFORE DELETE ON "record"
    FOR EACH ROW EXECUTE FUNCTION "clear_activity_changes_of_deleted_record"();
