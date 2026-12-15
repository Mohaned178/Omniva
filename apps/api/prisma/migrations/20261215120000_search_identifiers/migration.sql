-- Search reads an identifier such as "ABC-1234", "12/345/67" or "A.B.123" by its parts and with
-- its punctuation left out. PostgreSQL's parser reads "ABC-1234" as "abc" and the signed number
-- "-1234", so "1234" found nothing. The words a search looks in are this text instead: the text
-- as it is, with each hyphen, slash or dot between letters or digits turned into a space, then
-- the same with it removed. Nothing is stored (ADR 0008): searches call this when they run.
-- The same rule is `searchableTextOf` in packages/domain-rules/src/search; change both together.
CREATE FUNCTION "search_text"(source text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT regexp_replace(source, '(?<=[[:alnum:]])[-/.]+(?=[[:alnum:]])', ' ', 'g')
    || ' ' || regexp_replace(source, '(?<=[[:alnum:]])[-/.]+(?=[[:alnum:]])', '', 'g')
$$;
