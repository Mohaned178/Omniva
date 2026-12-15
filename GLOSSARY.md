# Omniva

A Personal Life Management Platform: one private place where the different areas of a person's life are kept and connected, so information in one area supports the others.

## Structure

**Record**:
Any single entry in Omniva, of any building block: a car, a passport, a subscription, a task.
_Avoid_: Item (an Item is one building block), entry, object

**Type**:
A specific kind of record built on a building block, such as "Car" on Item or "Passport" on Identity document. Built in or created by the user. A record's Type decides its home module.
_Avoid_: Category, class, kind

**Archived**:
A record the user has put away: hidden from the Overview, still searchable, with its links and history kept. Any record can be archived.
_Avoid_: Deleted, hidden, inactive

**Deletion**:
Taking a record out of Omniva for good, once the user has seen everything linked to it. Its files and the Capture it was sorted from go with it; its links go while the records at their other end stay; the Activity Timeline keeps only that a record was deleted. Archiving is the way to put a record away and keep it.
_Avoid_: Removal, trashing, archiving

**Lifecycle state**:
Where a record stands in its own life, specific to its building block: an Item is owned or disposed; an Obligation is active, ending, ended or expired; a Document is valid or expired; a Task is open or done; a Plan is upcoming, in progress or past.
_Avoid_: Status (too vague), stage

**Disposed**:
The lifecycle state of an Item that is no longer owned: sold, given away or discarded.
_Avoid_: Deleted, removed, archived

**Disposal**:
What the user does to an Item that is no longer theirs: they say whether it was sold, given away or discarded, with the sale price if it was sold, and it becomes Disposed. Omniva then asks about each Obligation linked to the Item ("Have you cancelled the insurance?") and marks it ended only when the user confirms; until then the Obligation and its reminders stay as they were. The Item's own Key dates and the reminders of its warranty end with it.
_Avoid_: Closing, write-off, deletion

**Warranty status**:
Whether an Item is under warranty today, read from the date its warranty ends: under warranty until that date, past it, not recorded, or ended with the Item once it is Disposed.
_Avoid_: Guarantee status, coverage

**Maintenance**:
A service or repair done to an Item, logged as an Event that maintains it, with what it cost as a Money record that costs the Item and the Person who did it, if the user says so. A repair that is still to be done is a Task that maintains the Item.
_Avoid_: Service record, repair ticket

**Claim**:
A request to a warranty or an insurer, tracked as a Task linked to the Item it is about, with the user's notes (such as the reference number) and a follow-up date. Omniva prepares and tracks a claim; it never files one.
_Avoid_: Case, ticket, claim record

**Ending**:
The lifecycle state of an Obligation whose cancellation is pending until the user confirms it has really ended.
_Avoid_: Cancelled, closing

**Cancellation**:
What the user starts on an Obligation to stop it: Omniva shows how to cancel from the user's own notes on the record, creates a Task to do it and marks the Obligation Ending. It becomes ended only when the user confirms it; the user can also withdraw it, and the Obligation is active again.
_Avoid_: Unsubscribe, termination

**Expired**:
The lifecycle state of a Document or Obligation whose action-required renewal date has passed, until the user enters the new date. Omniva does not claim it has ended.
_Avoid_: Lapsed, ended, overdue

**Custom type**:
A Type a user makes for their own workspace, inside a module or the general area, choosing its building block and its fields, some of which may be Key dates. Stored as data in the same definition shape as a built-in Type.
_Avoid_: User-defined type, template (a Template presets a Type's defaults)

**Custom field**:
A label and a value a user adds to one record beyond its Type's fields, such as "Parking space: B-14". Never a Key date.
_Avoid_: Extra field, attribute, property

**Tag**:
A short lower-case word a user puts on a record to find it again from any module. Each tag is kept once per record, however it was typed.
_Avoid_: Label, category, folder

**General area**:
The fallback home for custom Types that fit none of the twelve modules. It is not one of the twelve.
_Avoid_: Other, miscellaneous, uncategorised

**Template**:
A preset for creating records of a Type, with default key dates and reminders.
_Avoid_: Blueprint, form

**Workspace**:
The space that owns a set of records. Every record belongs to exactly one workspace; whoever created it is history, not ownership. Every user has a personal workspace; shared workspaces are joined by invitation.
_Avoid_: Space, vault (Vault is a separate concept), account

**Personal workspace**:
A user's own workspace, never reachable through membership of any shared workspace.
_Avoid_: Private space, my account

**Shared workspace**:
A workspace with several members, such as a couple or household.
_Avoid_: Team, group, family space

**Module**:
One of the twelve life areas (for example Assets & Possessions, Subscriptions & Services) that gives records a home and a domain-specific view. The General area is a thirteenth home for custom Types, not a module.
_Avoid_: App, section, category

**Home module**:
The single module a record belongs to; other modules may show it but never hold a copy.
_Avoid_: Primary module, owner module

**Building block**:
One of the ten fixed kinds that every record is built from: Item, Document, Money record, Obligation, Event, Task, Person, Note, Plan, Measurement. Never shown to users as words.
_Avoid_: Entity, base type, object

## Building blocks

**Item**:
Something a person owns, holds or has, such as a car, a laptop or an apartment.
_Avoid_: Asset, possession, thing

**Document**:
A file together with what it is about, such as an invoice, a contract or a passport.
_Avoid_: File, attachment, upload

**Stored file**:
The bytes of one uploaded file, kept apart from the database, attached to one record and scanned for malware before anyone can open it. It is scanning, available or infected; an infected file is thrown away and the user is told. A Document is a record about a file, while any record can have stored files attached.
_Avoid_: Attachment, blob, upload

**Cover photo**:
One of a record's own image files that the user chooses to show as the record's header picture instead of the drawing for its Type. The user can change or remove it at any time, and removing it only restores the drawing; the file stays attached. It is a display choice, never a Link.
_Avoid_: Thumbnail, avatar, banner

**Smart view**:
A saved question that answers by what things are, never by where they were put. Over Documents Omniva ships three: expiring soon (valid, with an expiry within the next 90 days), without a link (connected to no record, a Holder not counting as a connection) and recently added. A member can also save any search (its words, and optionally one Type or tag) under a name; it keeps the question, never the answer, and is the member's own. Omniva has no folder tree.
_Avoid_: Folder, filter, collection

**Document pack**:
The available stored files of one record and of the Documents linked to it, downloaded together as one ZIP: a claim pack from an Item, a trip pack from a Plan, which also holds the files of the Events that are part of it.
_Avoid_: Bundle, export

**Full export**:
Everything a user has in a workspace, taken out as one ZIP: a complete JSON file Omniva can read back in, a CSV for each Type, every available stored file and a README. It is prepared in the background, needs Re-authentication, is announced in the Security log and by email, and can be downloaded only for a limited time. Records deleted before it was made are not in it.
_Avoid_: Backup, dump, data download

**Calendar feed**:
A read-only list of a workspace's Key dates and Events that the user's own calendar app subscribes to by a secret link. It is off by default; Omniva says in plain words what leaves it when it is on. Titles are generic unless the user chooses full titles, and turning the feed off or making a new link makes the old link stop working at once.
_Avoid_: Sync, calendar sharing, subscription (a Subscription is a Type)

**Identity document**:
A Document that identifies a person and usually expires, such as a passport, ID card or driving licence. Its home module is Documents & Files.

**Holder**:
The Person an Identity document belongs to.
_Avoid_: Owner, bearer
_Avoid_: ID item, travel document

**Money record**:
A single amount of money connected to something in life, such as a purchase cost or a repair bill. It keeps its own currency. Either projected or recorded; Omniva never marks money as paid.
_Avoid_: Transaction, expense, payment

**Projected money record**:
A Money record generated from an Obligation's cycle. Counted in totals as projected, never treated as paid, and never needs confirming.
_Avoid_: Expected payment, scheduled payment, pending transaction

**Recorded money record**:
A Money record the user entered or confirmed.
_Avoid_: Actual, paid, settled

**Obligation**:
An ongoing commitment that repeats or renews, such as a subscription, insurance policy, rent or loan. It has a cycle and a next renewal date. Shown to users as "Recurring".
_Avoid_: Bill, subscription (a subscription is one kind of Obligation), contract

**Auto-renewing**:
An Obligation that renews in the real world without the user acting, such as most subscriptions and some insurance policies.
_Avoid_: Automatic, rolling

**Action-required renewal**:
A renewal that happens only when the user acts, such as a passport, a driving licence or a policy that is not auto-renewing. Omniva never rolls it forward; once its date passes, the Document or Obligation is expired.
_Avoid_: Manual renewal, expiry (an expiry is its date)

**Event**:
Something that happens at a specific time, such as an appointment or a flight. Its start is also its key date.
_Avoid_: Meeting, calendar entry

**Timed Event**:
An Event at a time of day in its own time zone, which it keeps wherever the user is; each occurrence keeps that local time across daylight-saving changes. Any other key date is a day with no time zone.
_Avoid_: Appointment, scheduled event

**Task**:
Something a person needs to do.
_Avoid_: To-do, action item, reminder

**Find-date task**:
The Task Omniva offers to make when a record is missing a key date, whose one job is finding that date. There is one per missing date; once it exists, the Overview links to it instead of offering another.
_Avoid_: Reminder task, missing-date task

**Person**:
Someone in a user's life, recorded for private use within one workspace. Every Person's home is the People directory (Social & Relationships).
_Avoid_: Contact, user, member

**Me**:
The Person record that represents a user in their own personal workspace.
_Avoid_: Profile, self, owner

**Note**:
Lightweight text linked to anything.
_Avoid_: Comment, memo

**Plan**:
A time-bound life situation that groups records from several modules, such as a trip or a move. Its home module comes from its Type (a Trip lives in Travel).
_Avoid_: Project, collection, folder

**Trip**:
A Plan for time away from home, with a start and an end day, whose bookings (Events) and Documents are part of it. Its home module is Travel. It is upcoming before its start day, in progress from its start day through its end day, and past after, by date alone and never stored; one missing a date has no status. What it cost is its Cost of ownership.
_Avoid_: Journey, holiday, itinerary

**Booking**:
A flight, stay or ticket: a Timed Event that is part of a Trip. It starts at a time in its own time zone, which the Trip page shows as local time ("07:40 London time"). One with only a day shows that day, and one with no start shows none.
_Avoid_: Reservation, itinerary item

**Traveller**:
A Person a Trip involves. The Trip checks are made for each Traveller.
_Avoid_: Passenger, guest

**Measurement**:
A value recorded over time, such as mileage or a meter reading. Shown to users as "Readings".
_Avoid_: Metric, log entry

## Connections

**Link**:
A stored connection between two records in the same workspace, of a named Relationship. Visible from both sides.
_Avoid_: Reference, association, relation

**Relationship**:
The named kind of a Link: attached to, costs, covers, maintains, part of, involves, located at, replaces, related to.
_Avoid_: Link type, edge

**Connection suggestion**:
A question Omniva asks as a record is created, by a rule, naming records already there it might link to and why it asks. The user confirms each; nothing is linked unless they do. Never stored.
_Avoid_: Suggested link, auto-link, smart link

**Inferred connection**:
A connection Omniva computes from Links by rules and never stores, such as "possibly covered by" or overlapping cover.
_Avoid_: Suggested link, smart link, derived link

## Time and attention

**Key date**:
A meaningful date on any record, such as an expiry, renewal or due date. Key dates feed the calendar and reminders. Shown to users as "Important dates".
_Avoid_: Deadline, due date (one kind of key date)

**Month-only date**:
A key date known only to the month ("March 2027"). It reminds early enough to be safe and invites confirming the exact day.
_Avoid_: Approximate date, fuzzy date

**Occurrence**:
One day a key date falls on. A key date given a new day, or one that recurs, has a new occurrence; reminders are delivered and handled for one occurrence.
_Avoid_: Instance, event (an Event is a building block)

**Passed key date**:
A key date whose last day has ended in the user's time zone. Omniva then moves a recurring Event on to its next occurrence, auto-rolls an auto-renewing renewal, or expires an action-required one; any other date simply stays passed.
_Avoid_: Overdue (a Task past its due day), lapsed

**Recurrence**:
How the key date of an Obligation, Task or Event repeats: every so many days, weeks, months or years, counted from the day it started, with its next occurrence. A monthly or yearly recurrence on a day a month lacks falls on that month's last day. An Obligation's recurrence is its cycle.
_Avoid_: Repeat rule, schedule, frequency

**Occurrence window**:
The thirteen months ahead for which a recurrence's occurrences are worked out, so a whole year of them is always in view.
_Avoid_: Horizon, lookahead

**Auto-roll**:
Omniva moving an auto-renewing Obligation's renewal date on to its next occurrence once the date has passed. An automatic change.
_Avoid_: Auto-renew (the real-world renewal), rollover

**Date missing**:
The state of a key date the user doesn't know yet, surfaced gently until it is filled in.
_Avoid_: Unknown date, empty date

**Attention list**:
What needs the user's notice, shown first on the Overview: key dates coming up or just passed, dates missing, and every reminder that has come. A reminder stays on it until it is handled, whatever happened to its email.
_Avoid_: Notifications, to-do list

**Reminder**:
A notice that a key date is coming, sent when one of the date's reminder rules says (an Event's start counts as a key date). Reminders are not records of their own.
_Avoid_: Alert, notification (the delivery, not the reminder)

**Reminder rule**:
How long before a key date a reminder comes, such as "30 days before". Every Type has default rules, which a new record starts with and the user can change.
_Avoid_: Alert setting, notification rule

**Due notice**:
One reminder waiting for its day: a key date, one of its reminder rules and the day that rule gives. Each is delivered exactly once, unless a later one for the same date has already gone out or the date has passed.
_Avoid_: Scheduled notification, job, alarm

**Urgent reminder**:
A reminder too close to its key date to wait for the next digest, so Omniva notifies the user directly; less urgent reminders go into the digest.
_Avoid_: Priority, critical alert

**Handled**:
A reminder the user has dealt with: its key date leaves the attention list and nothing more is sent about that date. A new date starts reminding afresh.
_Avoid_: Done (a Task's state), dismissed, read

**Snoozed**:
A reminder the user has put off until a day they choose. Until then its key date is off the attention list and its reminders wait.
_Avoid_: Postponed, muted, hidden

**Time zone**:
Where in the world the user is, which decides when their day begins: key dates have no time of their own, so a reminder comes on its day as the user's current time zone counts it.
_Avoid_: Locale, region, offset

**Quiet hours**:
The hours of each night, in the user's time zone, when Omniva notifies no one. A reminder whose day comes during them still reaches the app at once; its email waits until they end.
_Avoid_: Do not disturb, mute, silent mode

**Test notification**:
An email the user asks Omniva to send them now, so they know reminders reach them.
_Avoid_: Test reminder, ping

**Delivery problem**:
Emails to a user's address that keep failing or come back undelivered, which the user is told about so they can fix the address. Their reminders still reach the app.
_Avoid_: Bounce (one kind of problem), email error

**Reconciliation**:
Omniva's daily check that its schedule of due notices is exactly what the key dates give, repairing any difference it finds and raising an alert for each.
_Avoid_: Sync, audit, repair job

**Digest**:
The periodic summary that gathers what is coming up, decisions to make and items to sort.
_Avoid_: Newsletter, report

**Digest day**:
The day a Digest is for: a Monday in the user's time zone, every Monday, every other Monday, or the first Monday of the month, by the cadence the user chose. Its Digest goes out that morning, outside quiet hours; quiet hours that hold it back send it within two days, and never after.
_Avoid_: Send day, due date

**Quiet week**:
A Digest period in which nothing is coming up, nothing to decide, nothing to sort and nothing to connect. Omniva sends one line saying so, unless the user turned that off.
_Avoid_: Empty digest

**Inbox**:
Where captures wait until they are sorted.
_Avoid_: Drafts, unsorted

**Capture**:
Raw input (a file, a forwarded email, some text) waiting in the Inbox. A capture is searchable but is not a record: it creates no reminders, calendar entries or totals until sorted into a record. A user may add two optional hints when capturing: a record it likely belongs with and a date it likely concerns. A hint only helps the sorting; it is never a Link or a Key date.
_Avoid_: Draft record, unsorted item, inbox item

**Capture suggestion**:
What Omniva works out, by fixed rules in the background, that a capture may be: it may belong with a record already there (an email from a known sender matches a subscription), or it may duplicate another capture in the Inbox. The user confirms or dismisses it; confirming a duplicate merges the two, and nothing is merged or linked unasked.
_Avoid_: Auto-sort, smart sort, auto-merge

**Inbox nudge**:
One quiet line on the Overview, worded "N things are waiting in your Inbox. They set no reminders until you sort them." with the action "Sort them", shown only when captures have waited a while. It is a pointer to the Inbox, not a count badge, a Reminder or an Attention list entry, and it is absent when nothing has waited.
_Avoid_: Inbox alert, unread badge, backlog warning

**Date spotting**:
Omniva noticing, by fixed rules and without AI, a date in the text of a capture as it is typed ("renews 14 Dec") and offering it as the capture's optional date hint. The user confirms or dismisses it; nothing is filled in unasked, and the hint is never a Key date.
_Avoid_: Auto-date, date detection, smart date

**Forwarding address**:
A user's own private email address with a random, unguessable name. An email sent to it from one of the user's verified senders becomes a capture. The user can replace it at any time; the old one stops working at once.
_Avoid_: Inbox address, intake address, alias

**Verified sender**:
An email address the user has proved is theirs, so Omniva accepts mail from it at their forwarding address. The address they signed up with is one from the start; any other, such as a work mailbox, is added and then confirmed by a link Omniva emails to it. Mail from any other address is discarded, never put in the Inbox.
_Avoid_: Allowed sender, whitelist, trusted address

## History and trust

**Activity Timeline**:
The record of changes and actions on records within a workspace, including automatic ones. Records changes, never views.
_Avoid_: Audit log, feed, history (history is a record's own changes)

**Automatic change**:
A change Omniva makes to a record on its own, such as an auto-roll or an expiry, shown on the Activity Timeline as "by Omniva". The user can undo it; once undone, Omniva does not make it again for that occurrence.
_Avoid_: System change, automation

**Import batch**:
The records one spreadsheet import created, kept together so the import is a single entry on the Activity Timeline and can be undone as a whole. Undoing removes the batch's records, and is refused once any of them has been changed, linked or given a file, so the user's later work is never lost silently.
_Avoid_: Import job, bulk import

**Security log**:
A user's record of sign-ins, devices, exports and sharing changes, visible only to that user.
_Avoid_: Audit log, activity log

**Sensitive field**:
A field a Type designates as needing extra protection, such as an Identity document's number or a policy number. Its value is encrypted with the Workspace key, so it cannot be searched, and a change to it appears on the Activity Timeline without its values.
_Avoid_: Secret field, private field, encrypted field

**Workspace key**:
The key one workspace's stored files and Sensitive fields are encrypted with, itself protected by Omniva's master key in a managed key service. Omniva holds it, so this is not end-to-end encryption.
_Avoid_: Encryption key, user key

**Crypto-shredding**:
Destroying a Workspace key, so that the workspace's stored files and Sensitive fields can no longer be read: at once in Omniva itself, and in every backup within 14 days, when the last backup holding the key expires. User deletion begins with it.
_Avoid_: Key deletion, wiping

**Vault**:
An optional end-to-end encrypted area for sensitive files and notes, excluded from search, insights, automation and AI.
_Avoid_: Safe, locker, secure folder

**Insight**:
A fact Omniva derives from records and shows in context, such as a cost of ownership or a yearly total. It always states what it includes.
_Avoid_: Analytics, report, stat

**Cost of ownership**:
An Insight on a record: what it costs, in two figures that are never added together. "So far" is what is recorded: the record's own purchase price, when its Type has one and it is filled in, and the Money records the user entered that cost it. "Expected" is what its Obligations are projected to cost, with the window of days it covers. Each figure names what it includes, and is marked approximate when any part was converted, with the rate, its date and its source.
_Avoid_: Total cost, TCO, expenses

**Trip check**:
An Insight on a Trip, made again whenever it is looked at. For each Traveller it says whether their Identity document is valid through the Trip plus a margin (six months unless the Trip sets another), and whether a policy that covers them spans the Trip dates, or says "no travel insurance found". It says what it rested on, and says "can't tell" rather than guess when a date is missing or only a month. It also always prompts the user to check the official entry requirements for the destination, and never states them.
_Avoid_: Travel advice, visa check, entry requirements

**All recurring**:
The view of every Obligation in use across modules (subscriptions, insurance, rent or mortgage, utilities, loans, memberships) with monthly and yearly totals and a timeline of renewals. Each commitment counts at its current price, as often as its cycle repeats, until it is ended; one with no price or cycle yet is listed and said not to be counted. A Free trial is not in it, having an end and no cycle.
_Avoid_: Subscriptions overview, bills list

**Price history**:
The prices an Obligation has had, oldest first, starting from the price it was first recorded at, read from the record's own history, so each is dated by the day the user recorded it, not the day it took effect. Its year-on-year change compares today's price with the one a year ago, in the same currency; a price that was only first set is not a change.
_Avoid_: Price log, price update

**Checklist**:
The common categories and named services Omniva offers so many subscriptions can be added at once. It holds names only, never prices; each service ticked becomes a Subscription with no price yet.
_Avoid_: Catalogue, template

**Exchange rate**:
The rate an amount is converted at into the main currency, kept with the date it was published and where it came from. Any amount converted with one is approximate.
_Avoid_: FX rate, conversion rate

## People and access

**User**:
A human who signs in to Omniva.
_Avoid_: Account, customer, member

**User deletion**:
A user leaving Omniva with everything of theirs, after Re-authentication: their personal workspace with all it holds, their sign-in and their Security log are deleted, and the workspace's key is destroyed by Crypto-shredding. Users see it as deleting their account.
_Avoid_: Account deletion (outside wording users see), deactivation, closing

**Device**:
One place a user is signed in, such as a browser on a phone. The user can see every one and sign any of them out.
_Avoid_: Session (in wording users see), login, client

**Second factor**:
What a user who has turned on two-factor sign-in gives after their password: a code from their authenticator app, or a Recovery code.
_Avoid_: 2FA code, OTP, token

**Recovery code**:
One of a set of single-use codes a user receives when they turn on two-factor sign-in, to stand in for their authenticator app when it is lost. A new set replaces the old one.
_Avoid_: Backup code, emergency code

**Passkey**:
A key held by the user's device or password manager that signs them in on its own, with no password and no Second factor.
_Avoid_: Security key, biometric login, WebAuthn credential

**Second-factor reset**:
How a user who has lost their Second factor and their Recovery codes gets back in: after their password and an emailed link, a 72-hour wait that is announced by email, in the app and in the Security log, and that the user can cancel. Two-factor sign-in is turned off only when the wait ends.
_Avoid_: 2FA recovery, account recovery

**Re-authentication**:
Proving again who you are, with the password and any Second factor, immediately before a sensitive action: a full export, changing the email address, password or two-factor sign-in, or deleting the account.
_Avoid_: Step-up, sudo mode, confirm password

**Sign-in lockout**:
A temporary refusal of every sign-in to one email address after too many wrong passwords or Second factors, even with the right one; the user is emailed when it starts.
_Avoid_: Account lock, ban, suspension

**Member**:
A user's participation in a workspace, with a role (Owner, Editor or Viewer). In each workspace, a member is represented by a Person record connected to their User.
_Avoid_: Participant, collaborator, user

**Main currency**:
The currency a workspace's totals are shown in; amounts in other currencies are converted and marked approximate.
_Avoid_: Base currency, default currency

**Account**:
Only a financial account, such as a bank account (a Type of Item). Never a user's login.
_Avoid_: Using it for users, logins or subscriptions to Omniva

**Managed profile**:
A Person whose records are managed by a user on their behalf, such as a child, without that person having access.
_Avoid_: Dependant account, child account, sub-user

## First session

**First session**:
A new user's guided first visit: the privacy promise, an optional Starting point, a few Prompts, and a landing on the Overview with real dates. Every step can be skipped, and nothing is saved before the user confirms it.
_Avoid_: Onboarding, setup wizard, tutorial

**Starting point**:
The optional answer to "What brought you here?" (What am I paying for?, My car / my things, Getting organized, Upcoming trip) that decides which Prompts the First session shows. It is never required and is not kept on the user.
_Avoid_: Trigger, persona, goal

**Prompt**:
One short question in the First session that asks only what a thing is and the one Key date that matters for it, and makes a record of the Type when answered. A Prompt can be skipped.
_Avoid_: Step, form, quiz question

## Measurement and operations

**Product event**:
A note that something happened in Omniva, such as a record added or a reminder set, kept to measure whether Omniva works for people. It carries when it happened, who did it by their random id, and fixed names only, never anything the user wrote. It goes when the user deletes their account, or when the record or file it is about is deleted.
_Avoid_: Analytics event, tracking, telemetry

**Save**:
A reminder that came and was Handled before its key date, so the thing it reminded of did not slip.
_Avoid_: Conversion, success, catch

**Late reminder**:
A reminder still not delivered to the app, or an urgent one whose email has still not gone out outside quiet hours, more than five minutes after it was due. Omniva's operators are alerted to every one.
_Avoid_: Delayed reminder, missed reminder (a missed one never comes)

**Restore drill**:
The monthly rehearsal of a recovery: a copy of the production database as it was a little earlier is made on a temporary branch, checked against production, and thrown away. A failed drill alerts the operators.
_Avoid_: Backup test, disaster recovery test
