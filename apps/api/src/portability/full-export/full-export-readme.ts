/** The README at the top of a Full export: what is in it and how to read it. */
export function fullExportReadme(exportedAt: string): string {
  return `Your Omniva export
==================

Made on ${exportedAt}. It holds everything you had in this workspace when it was made.

What is in this ZIP
-------------------

omniva-export.json
  Everything you made, in one file Omniva can read back in: your records (archived and
  disposed ones too, with their Sensitive fields), the Types you made yourself, the links
  between records, your Captures, and a list of your files with where each is in this ZIP.
  It says "format": "omniva-full-export" and a "version", so a program can tell what it reads.

csv/
  One spreadsheet for each Type, named after the Type, with a line for each record of it, to
  open in Excel, Numbers or Google Sheets. The columns carry the words Omniva shows, and
  the Types you made yourself keep the names you gave their details. Money is written as the
  amount as it is written, such as 17.99, with its currency in its own column. Dates are
  written 2027-03-14, or 2027-03 when only the month is known. Sensitive fields are in these
  spreadsheets too, as they are in the JSON file. Values that a spreadsheet would run as a
  formula start with an apostrophe. The JSON file keeps every value exactly as it was, with
  money in minor units (1799 for 17.99), and is the file to read back into Omniva.

files/
  Your original files, as you uploaded them. Each record's files are in a folder named
  after the record's id (files/<record id>/), Captures' in files/captures/<capture id>/,
  and files attached to nothing in files/unattached/. omniva-export.json says which file
  belongs where.

What is not in this ZIP
-----------------------

Things Omniva works out from your records are left out, since it builds them again from the
records: Key dates and reminder schedules, the search index, Insights and digests.

Some of what you did in Omniva is not in this ZIP either: the Activity Timeline, what you
snoozed or marked handled on a reminder, your saved searches and your workspace settings.
Files that were still being scanned, or that were found to hold malware, are left out too.

Keep this ZIP safe
------------------

It holds everything in your workspace, in plain files that anyone who has them can read. The
download link stops working after a day. Omniva has noted this export in your Security log.
`;
}
