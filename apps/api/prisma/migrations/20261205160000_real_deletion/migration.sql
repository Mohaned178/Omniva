-- ── Real deletion (spec C36, C37, A18, M142; ADR 0004) ──

-- A deleted record leaves one entry on the Activity Timeline, saying only that a record was
-- deleted. It names no record, so nothing of the record outlives it.
ALTER TYPE "activity_action" ADD VALUE 'deleted';

-- A Capture sorted into a record became that record, and what the user typed lives on in it.
-- Deleting the record deletes the Capture too, so its text never outlives the record in the
-- database, a search or an export. A Capture only hinting at a record still loses the hint.
ALTER TABLE "capture" DROP CONSTRAINT "capture_sorted_record_id_fkey";
ALTER TABLE "capture" ADD CONSTRAINT "capture_sorted_record_id_fkey" FOREIGN KEY ("sorted_record_id") REFERENCES "record"("id") ON DELETE CASCADE ON UPDATE CASCADE;
