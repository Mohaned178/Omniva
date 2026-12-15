# M7 Fixes from the user test

[GitHub milestone 7](https://github.com/Mohaned178/Omniva/milestone/7) · branch `milestone/m7-user-test-fixes` · starts after M6 is merged (done: #118, 274abef)

On 13–14 Dec 2026, a new account used every feature end to end, against `main` at 274abef: about 90 scripted browser sessions, at desktop and phone sizes. This milestone fixes what that test found, and adds one feature the owner chose: richer possessions.

Unlike M1–M6, M7 changes behaviour, not looks. So every fix starts with a test that reproduces the bug and fails (`/tdd`), at the highest seam that fits. New screens and controls follow the M1 kit. None of them has a Figma frame.

## Owner's decisions (14 Dec 2026)

- **Addition:** richer possessions (U12). These were not chosen:
  - adding a capture to an existing record;
  - turning a trial into a subscription;
  - a snooze day picker;
  - sharing to Omniva from the phone;
  - a sample digest.
- **Cost of ownership:**
  - It counts the item's own purchase price.
  - It shows "So far" separately from "Expected".
  - `GLOSSARY.md` changes through `/domain-modeling` (U10).
- **Monthly subscriptions:** the suggested reminder stays at 3 days before, and spec story 47 is reworded (U14).
- **Password reset by email:** it ends every session and lifts the sign-in pause (U11).
- **Password reset and two-factor (15 Dec):** keep spec A12's exception. Without two-factor sign-in, a reset ends every session. With it, devices stay signed in so the "second factor is being reset" warning reaches them. The reset email says which happened, and the sign-in pause is lifted either way (U11).
- **Search and Sensitive fields (15 Dec):** only non-sensitive identifiers become findable. Policy and identity-document numbers stay out of search, as ADR 0013 says (U06).
- **Out of M7:**
  - The export and delete screens (#114): they wait on the ADR 0013 backup decision.
  - Birthday reminders on People: these are "deeper Social", which the spec has out of scope.

## Choices the plan left open (settled by the principle order, 15 Dec)

- **U01:** the import mapping gains a `cycle` column property next to `title` (not a field-key target). An imported Obligation is auto-renewing, as in the form. New row problems: `too_many_decimals`, `not_a_cycle`. The cycle-word parser lives in `packages/domain-rules/src/recurrence/`.
- **U02:** Activity entries gain `isUndone`. An import's Undo is offered only while the API would accept it (no record changed since). Undo asks in a dialog. The Overview's "What changed" offers the same Undo. An `import_undone` row never offers Undo.
- **U03 and U07:** built-in Type names and field labels move from `messages/en.json` into one shared wording file in `packages/schemas`. The web merges it into its messages, and the API reads it for unique names (U07) and CSV headers (U03). CSV keeps a separate Currency column. Dates are written `2027-03-14` and month-only dates `2027-03`. Sensitive fields are in the CSV, as they are in the JSON. A clashing file name gets `-` plus the first 4 characters of the Type's id.
- **U04:** a snooze may end on the date it is about, not after. "Ask me on…" defaults to the day before the date. "Snooze for a week" stops at the date. An old snooze past its date is capped when read. For a recurring date, the limit is that occurrence's date. A held reminder is sent on the date.
- **U05:** a missing date's attention item carries `findTaskId` when a find-the-date Task exists. A custom Event Type repeats its first date. Marking a repeating Task done writes a "Done, next due …" History entry. "Repeats" reuses the cycle field.
- **U07:** names are checked in the create transaction, under a per-workspace lock. Existing duplicates stay as they are.
- **U08:** account pages (security log, devices, passkeys) use the current workspace's time zone. The signed-out two-factor reset page uses the device's zone and names it. An instant reads "23 Dec 2026, 23:51". Unused date hooks are deleted.
- **U09:** History shows a reminder change as "Reminder: 30 days before → 3 days before" and a cycle change as "How often it renews: none → monthly". Undo is offered only when the API would accept it, including "changed since". Linked records outside the known groups go under "Other".
- **U10:** Type definitions name their purchase-price money field (`purchasePriceField`). There is no single total: "So far" and "Expected" stand side by side, on Trips too. Exchange rates show 4 significant figures everywhere, Recurring included.
- **U12:** new fields reuse Vehicle's keys (`purchasePrice`, `currency`, `warrantyExpiresOn`, `serviceDueOn`), plus `valuationDueOn` on Valuable, which is a Key date with a 30-day reminder. Electronics and Appliance stop sharing one definition, so only Appliance gets a service date.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | U01, U04, U05, U06, U07, U11, U12 | independent areas: import, reminders, tasks, search, types, sign-in, the Assets pack |
| 2 | U02, U03, U08, U09, U10 | U02 needs U01's import; U03 shares U01's money formatting; U10 needs U12's price fields |
| 3 | U13, U14 | wording and spec sweeps touch many files, so they go last to avoid conflicts |

Wave 1 has seven items. They still run at most three at a time (see the README).

## Progress

- U01, U02, U03, U04, U05, U06, U07, U11, U12 merged (15 Dec). Built-in Type wording now lives in packages/schemas/src/records/built-in-type-wording.en.json.
- U14 box 1 done on the milestone branch (spec story 47 reworded, 15 Dec).
- In progress (15 Dec): U08, U09 (built; boundary fix and Seam 3 pending), U10, U13 with U14 box 2.

## Items

### U01 Import reads prices as written, and the cycle
Effort high · stories 136, 103 · specs it touches: none yet (add `import.spec.ts`) · API: `apps/api/src/portability/import-rows.ts`

**Found:**
- `11.99` and `2.99` are refused as "Cost is not valid".
- `30` imports as **€0.30**, and `4.00` as €0.04.
- Cause: money is stored in minor units, but `valueOf` passes `Number(text)` through unchanged.
- There is also no column that can fill the cycle, so an imported subscription never counts in Recurring.

- [x] A Seam 1 test imports `30`, `11.99` and `2.99` in EUR. It fails first, then passes with €30.00, €11.99 and €2.99.
- [x] Amounts are read as written, with a dot for decimals. They become minor units by the row's own currency, or by the main currency when no column gives one.
- [x] More decimals than the currency allows, or text, is a row problem that says which.
- [x] For an Obligation Type, a column can fill "How often it renews". These words are recognised: "week", "month", "year", "weekly", "monthly", "yearly". Anything else is a row problem.
- [x] Imported subscriptions with a price and a cycle count in Recurring.

### U02 Undo an import from Activity
Effort medium · story 136 · specs it touches: activity

**Found:**
- The import screen says "undo the whole import on the Activity page".
- The Activity row "Imported from a spreadsheet: 1 record" has no Undo.
- The API `POST …/imports/{id}/undo` works.

- [x] The import's Activity row has Undo. It asks first, naming how many records will go.
- [x] After the undo, the row reads as undone and offers no second Undo.
- [x] A Seam 3 journey: import, undo, and the records are gone from search.

### U03 Export spreadsheets people can read
Effort medium · story 137 · API: `apps/api/src/portability/full-export/`

**Found:**
- In the CSVs, money is in minor units: Netflix shows `1799`.
- Custom Type columns are named `field1, field2, field3`.
- Headers are internal keys, such as `documentNumber`.
- Files are named like `custom_3bded456….csv`.

- [x] CSV money columns hold the amount as written, such as `17.99`.
- [x] CSV headers use the words the app shows. Custom Types use their own detail names.
- [x] A custom Type's CSV is named after the Type. A clash gets a short suffix.
- [x] `omniva-export.json` is unchanged, so it stays re-importable. The README says what the CSVs hold.

### U04 A reminder is never hidden past its date
Effort high · stories 52, 57, 54 · hard gate "zero missed reminders" · specs it touches: overview-decision, overview-coming-up, reminders

**Found:**
- "Ask me on…" for Spotify, which renews on 16 Dec, defaulted to 20 Dec. Accepting it:
  - removed Spotify from the decision card and from Coming up;
  - made the headline say "Nothing needs you this week";
  - stopped the held reminder email.
- Undo was only a short-lived toast.
- "Handled" and "Snooze for a week" give no feedback and no undo.

- [x] A rule in `domain-rules` with Seam 2 tests: a snooze never ends after the date it is about. The API refuses a later day with 400.
- [x] "Ask me on…" defaults to a day before the date, and its picker can't go past it.
- [x] A snoozed reminder whose date arrives comes back on its date, and its email is not lost (ADR 0012).
- [x] Handled and Snooze show the same "Noted … Undo" toast as "Ask me on…".
- [x] The record page shows a snoozed reminder ("Snoozed until 15 Dec"), with a way to bring it back.

### U05 Tasks can be done and can repeat
Effort high · stories 58, 115, 116, 44 · specs it touches: key-dates, overview-coming-up

**Found:**
- A task's own page and the Productivity list have no "Mark done". It exists only in a linked record's Connected list, so a task linked to nothing can never be completed.
- Tasks have no recurrence anywhere in the app. The spec has recurrence for Tasks and Events (RRULE).
- After "Make a task to find it", the Overview still offers the same button, so a second click makes a duplicate.

- [x] Mark done and Reopen work on the task page, in the Productivity list, and on its Coming up row.
- [x] Tasks, and custom Types that are Events, have a "Repeats" choice: no, every week, every month, every year, or every N months. Marking a repeating task done moves it to its next date, and History notes it.
- [x] Once a find-the-date task exists, the Overview links to that task instead of offering to make another.
- [x] Seam 1 and Seam 3 tests for each.

### U06 Search finds identifiers
Effort medium · story 127 · specs it touches: search

**Found:**
- "ABC-1234" (a plate), "WM-998877" (a serial number) and "1234" find nothing.
- "ABC" and "XK7Q2P" do work. The hyphen splits the identifier, and `-1234` is read as a negative number.

- [x] A Seam 1 test fails first, then finds plates, serial numbers and other non-sensitive identifiers that have hyphens, slashes or dots, both whole and by their parts.
- [x] Sensitive fields, such as the passport number, stay out of search.

### U07 Type names stay unique, and the Add menu holds only what users make
Effort medium · story 31 · specs it touches: custom-types, app-frame

**Found:**
- Two "Bicycle" types were accepted, and a custom "Passport" type sits beside the built-in one.
- The Add menu, the calendar filter and the import list each showed both.
- The Add menu offers "New maintenance" and "New disposal". Omniva makes these itself (`isMadeByOmniva`), and Import already hides them.

- [x] A new Type's name must be unique, ignoring case, among the workspace's Types and the built-in Types. A clash returns 409 and the form says so.
- [x] The Add menu leaves out the Types Omniva makes itself.

### U08 Dates and times in the user's own time zone and format
Effort medium · stories 41, 42 · specs it touches: sign-in-security, recurring, money

**Found:**
- These show UTC in US format, such as "Dec 13, 2026, 9:50 PM", while the user is in Cairo and the rest of the app writes "23:51" and "23 Dec 2026":
  - the Security log;
  - "last active" for each device;
  - "added" for each passkey;
  - the two-factor reset page and banner;
  - the Inbox time tooltips.
- Costs, price history, claims and the trip check write "Dec 23, 2026".
- On Recurring, a month-only date shows as "(1 February 2027)" instead of "(Feb 2027)".

- [ ] Every date and time the app shows uses the workspace's time zone and the one app format.
- [ ] A month-only date reads as a month everywhere it appears.

### U09 The record page and Inbox tell the truth
Effort medium · stories 134, 86, 34 · specs it touches: record-page, inbox, files, assets, trip

**Found:**
- History left out a cycle change (none to monthly) and a reminder change (30 days to 3).
- History still offers Undo on an automatic change that was already undone. The API then answers 409.
- The washing machine's "Everything about this item" says "Nothing is linked", and so does a trip's Connected card with a booking, while each page shows the links.
- A file that failed the malware scan looks like any other file in the Inbox.
- A Driving licence saved with a past expiry shows "Valid" until the worker runs.
- Ended subscriptions still show "Reminder 3 days before" in the Subscriptions list.
- After sorting a capture, the page asks for it again and gets a 404.
- A reused email-verification link lands on sign-in with no word of why.

- [ ] History lists every changed field, the cycle and reminders included.
- [ ] Undo is offered only while it can still work.
- [ ] Summaries never say "Nothing is linked" when something is.
- [ ] The Inbox and Files show a blocked file as blocked ("It failed the safety scan"), and a file being scanned as still checking.
- [ ] A record saved with a date already past gets its right state at once.
- [ ] Ended or cancelled commitments show no reminder.
- [ ] No request for a sorted capture after sorting it.
- [ ] A used verification link says the address is verified already and offers sign-in.

### U10 Cost of ownership: what it cost so far, and what is expected
Effort high · story 111 · specs it touches: money, vehicle

**Found:**
- The car's "What it has cost" (€4,236.73) included 13 future loan payments.
- It left out the €18,500 purchase price.
- The exchange rate shows as `0.017050298380221655`.

- [ ] Run `/domain-modeling` first. `GLOSSARY.md` "Cost of ownership" says that the item's own purchase price counts as a recorded part.
- [ ] Two figures: "So far" (the purchase price and entered costs) and "Expected" (projected payments, with their window). Each says what it includes.
- [ ] It counts the purchase-price fields of every Item Type with one, including U12's.
- [ ] The rate is shown to 4 significant figures, with its date and source.
- [ ] Seam 2 property tests for the arithmetic, and a Seam 1 test.

### U11 A password reset ends every session and lifts the pause
Effort medium · stories 11, 13, 16 · specs it touches: sign-in-security

**Found:**
- After a reset by email, another signed-in device stayed signed in.
- The sign-in pause outlived the reset, although its message says "or reset your password".

- [x] A reset by email ends every session of a user without two-factor sign-in (a two-factor user's devices stay signed in, spec A12), and its email says which happened.
- [x] A reset lifts the sign-in pause, for every address of the user.
- [x] Seam 1 tests: an old session gets 401 after a reset, and sign-in works at once after one.

### U12 Richer possessions (addition)
Effort high · stories 93, 94, 111 · ADR 0007 (types are packs, extendable) · specs it touches: assets, type-packs, record-form

Vehicle is the only possession with a price and several dates. Electronics and Appliances track only a warranty, and Furniture and Valuables track no dates.

- [x] Electronics, Appliance and Furniture get "Price paid" and its currency (a money field).
- [x] Furniture gets a warranty end date, with the same Warranty card and reminder as Electronics.
- [x] Appliance gets one optional "Next service due" date, with a suggested reminder 30 days before, as on Vehicle. It is a single date, not a maintenance schedule, which the spec has out of scope.
- [x] Valuable gets an optional "Next valuation due" date, for insurance.
- [x] Date-order checks: bought before warranty end, and bought before next service.
- [x] Labels and suggestions in `messages/en.json`; Import can map the new fields; Seam 1, Seam 2 and Seam 3 tests.

### U13 Wording and small fixes
Effort low · story 145 · specs it touches: links, recurring, reminders, record-form

- [ ] Link wording from the other side reads naturally. No "has cost this cost", and "this electronics" becomes "this item".
- [ ] Loans say "How often you pay" and "Next payment", not "renews".
- [ ] A free trial's list row says "Trial ends", not "Next renewal".
- [ ] Maintenance kinds read "Maintenance" and "Repair".
- [ ] Reminder emails name the date, as in "Disney+ trial: the trial ends in 1 day".
- [ ] The edit Preview for a month-only date doesn't say "Add the date".
- [ ] The main search box has a visible focus ring.
- [ ] "Connect it?" on a receipt or invoice also offers subscriptions and other commitments.

### U14 Spec follow-ups
Effort low · specs it touches: first-session

- [x] Spec story 47 says monthly commitments get a short reminder a few days before. It is suggested and can be changed.
- [ ] The first-session streaming and subscription prompts ask "every month or every year", with month chosen, so the suggested reminder fits the cycle.

## Owner review H

- [ ] Screenshots at three sizes of every page these items change, each shown beside the page as it was. The owner approves before the PR. There are no Figma frames for M7. New controls follow the M1 kit and plan §8.

## Milestone done

- [ ] Every item above is ticked, with the shared boxes from the README. Figma box 1 doesn't apply; review H stands in for it.
- [ ] The user-test journeys that found these bugs pass when run again.
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
