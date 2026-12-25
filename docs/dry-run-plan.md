# Una dry run: usability and testing plan (SAA-58)

Updated 2026-09-30; Part B updated 2026-10-11 for the changes made after the first dry run (`docs/decisions.md` item 26). The team's working copy, with the findings log and
dropdowns, is the shared doc:
https://claude.ai/code/artifact/3eb354a2-4db4-4a0a-9c0a-0249ca21179a.
This file mirrors it so the plan stays with the code; if the two
disagree, update this file from the doc.

## Purpose

The dry run passes when three new participants each get from the landing page to their own guide, and nobody hits a critical issue (defined in the last section). It is the PRD's Week 4 launch gate. This plan replaces the earlier September version of this file, because the product has changed a lot since then.

It runs in two rounds:

1. **Team pass (us, about 45 minutes each).** We work through the functional, content, device and analytics checklists (Parts B–E) and fix anything critical before real participants see it.
2. **Participant sessions (3 people, about 30 minutes each).** These are moderated think-aloud sessions (Part A) with admitted UBC international students who did not take the original 21-person survey. The survey panel is warm and would rate us generously.

**What we want to learn**

- Can a student who has never heard of Una understand it and start without help?
- Do they trust a step enough to act on it? Do they notice and use the sources?
- Which dates, words or steps confuse them?
- Do they find and use the calendar and email reminders at the end of the page?

**New since the last plan, so test these hardest**

| Area | What changed |
| --- | --- |
| Landing | New headline; the program buttons now sit right under the headline; the checklist box lists only what the guides contain |
| Intake | New description; the full alphabetical country list opens when the field is tapped |
| Timeline | Journey stepper, Next up card, phase accordions, progress count |
| Dates | Every step reads "Aim to do by …"; the old estimate banner is gone, and guessed dates carry an Estimated tag instead |
| Immigration steps | A "Last verified … on IRCC" note and a reminder to check IRCC before submitting |
| New steps | Co-op or work placement (conditional), checking your permit at the border, opening a bank account |
| Reminders | A dark closing card at the end: Add to my calendar (.ics download) and email sign-up |
| Tagline | Removed everywhere |

## Roles and setup

For each participant session, one person moderates and one takes notes. Nobody else speaks. In the team pass, each of us takes a slice of the test profiles below, so all seven country groups get covered.

| Role | What they do | Who |
| --- | --- | --- |
| Moderator | Runs the script in Part A; never explains or helps | |
| Note-taker | Fills the findings log live, with timestamps and direct quotes | |
| Data checker | Runs the metrics report after each session block (Part E) | |
| Content reviewer | Checks the new steps against their sources (Part C) | |

**Before any session**

- [ ] Everyone uses the same production link: *open question: confirm the live Vercel URL and paste it here*
- [ ] Use a private or incognito window for every run. Una saves progress in the browser, so an old run will change what you see.
- [ ] Write down the start time (with time zone) of each session block, for the metrics report.
- [ ] Participants use their own phone if possible, since that is how real students will use it. Have a spare phone and a laptop ready.
- [ ] Ask for consent to take notes, and to screen-record if you want to. Tell them we are testing the product, not them.

**Test profiles for the team pass**

The app sorts every citizenship into one of seven groups by what the student needs (visa or eTA, biometrics, medical exam). Each group gets its own guide, so test one country from each. Mix near and far arrival dates, because the page behaves differently when a student is close to flying.

| # | Citizenship | Level | Arrival date | Also tick "haven't booked my flight" | What this profile exercises |
| --- | --- | --- | --- | --- | --- |
| 1 | India | Graduate | ~4 months away | Yes | Full 11-step guide incl. biometrics and medical exam; Estimated tags |
| 2 | United States | Undergraduate | ~2 weeks away | No | No biometrics; many steps already past, so Next up shows overdue steps |
| 3 | United Kingdom | Graduate | ~3 months away | No | eTA guide; Next up is the co-op step, so test "Doesn't apply to me" |
| 4 | Iran | Undergraduate | ~5 months away | Yes | Visa, no medical exam |
| 5 | South Korea | Graduate | ~6 weeks away | No | eTA plus medical exam |
| 6 | Mexico | Undergraduate | ~2 months away | No | Visa, standard money transfer |
| 7 | Brazil | Graduate | Yesterday | No | Arrival already passed: almost everything is behind the student |

Timebox: team pass about 45 minutes per person; each participant session 30 minutes, with 15 minutes between sessions for notes.

## Part A — Participant sessions

Each session is 30 minutes and follows the same script, so the three sessions can be compared. The moderator reads the lines in quotes and otherwise stays quiet. If they ask for help, answer: "What would you do if I weren't here?"

**Who to recruit (3 people)**

- Admitted UBC international students who did not answer the original survey
- At least one graduate and one undergraduate student
- Different citizenship groups (for example one needing a visa, one with an eTA)
- Ideally someone who hasn't done their study permit, SIN or MSP yet

**Script**

1. **Intro (2 min).** "We're testing a website, not you. There are no wrong answers. Please think out loud: say what you're looking at, what you expect, and anything that surprises you."
2. **First impression (2 min).** Show the landing page and don't let them scroll yet. Ask: "What do you think this site does? Who is it for?" Note whether they spot the Graduate and Undergraduate buttons without scrolling.
3. **Build your checklist (3 min).** "Imagine you've just accepted your UBC offer. Use this to build your own checklist, with your real details." Note how they find their country and whether the date field is clear.
4. **Understand the guide (5 min).** "Tell me what you're seeing. What should you do first?" Note whether they read the Next up card, whether they understand "Aim to do by", and whether they notice the Estimated tag.
5. **Act on a step (5 min).** "Pick a step you'd actually need to do. How would you do it?" Watch whether they open the official link and whether they notice the sources and the "Last verified" line. Then ask: "Would you trust this enough to act on it? Why or why not?"
6. **Track progress (3 min).** "You've done that step. Show me how you'd record it." Then: "One of these steps doesn't apply to you. What would you do?" (For most people this is the co-op step.)
7. **Reminders (3 min).** Say nothing at first and see whether they scroll to the end. If they don't, ask: "Is there a way to get a reminder before a deadline?" Watch whether they choose the calendar, the email or neither, and ask why.
8. **Come back later (2 min).** "Close the tab. It's next week and you want to check your list again." Watch whether they reopen the same link and whether their ticks are still there.
9. **Rate and share (2 min).** Don't prompt for the rating button; note whether they find it. Then: "Would you send this to a friend? How?"
10. **Debrief (3 min).** Ask: "Anything confusing? Anything you didn't trust? Anything you expected that wasn't there?" If they mention housing, that's a known gap; note it but don't treat it as new.

**What the note-taker records per participant**

- Device, browser, and the citizenship, level and date they entered
- Time from landing to their guide appearing
- For each step of the script: done unprompted, done after a nudge, or not done
- Direct quotes, especially about trust, dates and confusion
- Any critical issue (definition in the last section), flagged immediately

## Part B — Functional checklist (team pass)

Tick each box once it works on your device. Anything that fails goes in the findings log, with the profile number and device.

**Landing**

- [ ] On a phone, the headline and both buttons are visible without scrolling
- [ ] The checklist box lists 8 items, and the housing note links to three UBC Student Housing pages (residence, graduate housing, off campus)
- [ ] Footer shows sources and "last checked 2026-09-24"
- [ ] Graduate and Undergraduate each open the intake page with the right level

**Intake**

- [ ] Tapping the country field opens every country (241) in alphabetical order; one without entry rules in Una (e.g. Kenya) shows a note linking to IRCC and only the 6 steps that apply to everyone
- [ ] Typing "in" shows India and Indonesia first
- [ ] Tapping outside the list or pressing Escape closes it
- [ ] Tapping "Build my checklist" with a field empty says what's missing
- [ ] An arrival date up to 30 days in the past is accepted (for students who have already landed)
- [ ] Back returns to the landing page

**Guide**

- [ ] The guide appears in under 2 seconds on campus wifi or mobile data
- [ ] The journey stepper marks the right phase with "You are here"
- [ ] Next up shows the earliest step not yet done, including overdue steps (profile 2)
- [ ] The current phase starts open; tapping another phase opens and closes it
- [ ] Each step shows a big number, "Aim to do by …", the title, "Official source: … · checked …", Mark done and Official page; profiles that ticked "haven't booked my flight" also show Estimated tags
- [ ] Details opens the explanation, documents, cost, sources and feedback; IRCC steps' details show the check-before-you-submit reminder
- [ ] Each official link and each source link opens the right page in a new tab
- [ ] No step lists the same source twice
- [ ] "See details" on the Next up card opens that step with its details showing
- [ ] "Remind me" jumps to the reminders card; "Save or print" prints every step, including closed phases

**Checkboxes and progress**

- [ ] Mark done turns the step number into ✓; Doesn't apply turns it into –; tapping either again undoes it
- [ ] The progress count updates, and a step marked "doesn't apply" is no longer counted
- [ ] "Doesn't apply to me" on the Next up card removes that step and shows the next one
- [ ] Reload: every tick is still there
- [ ] Change the arrival date (same country) in the link: ticks from the old date do **not** carry over
- [ ] Open a different country's guide: its ticks are separate

**Reminders card (end of page)**

- [ ] "Add to my calendar" downloads a file that opens in Google, Apple or Outlook Calendar
- [ ] The calendar has only upcoming steps, each with reminders at 9 AM a week and a day before (Apple, Outlook; Google Calendar uses your own notification settings)
- [ ] Download again after changing a tick: the events update instead of duplicating
- [ ] Email (coming soon): an invalid address shows an error; a valid one shows "Saved. We'll email you before your deadlines once reminders launch."
- [ ] Profile 7 (arrival yesterday): check how the card behaves when most dates are in the past

**Rating, sharing, returning**

- [ ] The floating rating button appears after scrolling down; thumbs up offers "Share on WhatsApp"
- [ ] Thumbs down shows reason chips and an optional text box
- [ ] Per-step thumbs work, and thumbs down asks for reasons
- [ ] "Share on WhatsApp" opens WhatsApp with the message filled in (try both iPhone and Android)
- [ ] Send your guide link to a teammate who already has their own guide: they must see the guide from the link, not their own saved profile
- [ ] If you used Una before today: reopening your old link shows a "content changed" banner, because every guide was updated on 2026-10-11
- [ ] The Una logo and "Start over" return to the landing page, which now shows "Welcome back — Continue" and reopens your guide

## Part C — Content accuracy review

The content reviewer opens each step's source page and confirms the step says what the source says, with nothing added. A step whose source doesn't back up a claim is a critical issue. Start with the three new steps: they went live on 2026-09-30 and nobody on the team has read them in the app yet.

| Step | Source it cites | What to check | Checked by |
| --- | --- | --- | --- |
| **New:** If your program has a required co-op or work placement | UBC – Co-op or student work placements | No work permit needed since April 1, 2026; eligibility list; medical exam before the study permit for restricted jobs | |
| **New:** Check your study permit before leaving the officer's desk | UBC – Get your study permit when you enter Canada | The three "may work" condition wordings are quoted exactly; 24 hours a week (20 on permits issued before Nov 8, 2024) | |
| **New:** Open a Canadian bank account | Financial Consumer Agency of Canada – Opening a bank account | The two ID options; original ID, not photocopies; may need to go in person | |
| Apply for your study permit | IRCC | Fee and online-only rule; the date is 90 days before arrival | |
| Biometrics | IRCC | Within 30 days of the instruction letter | |
| Immigration medical exam | IRCC | Panel physician; only for the countries that need it | |
| Pay tuition | UBC | Winter Session deadline; transfer lead time for slower money corridors | |
| Port of entry documents | IRCC | Carry-on document list; the two guides fixed for "your UBC" (UK graduate, South Korea undergraduate) now read "from UBC" | |
| Apply for SIN | UBC and Service Canada | Graduate day 3, undergraduate day 10 | |
| Apply for MSP | UBC and Government of BC | Which office handles it; the 3-month wait and iMED coverage | |
| Check MSP status | Government of BC | Follow-up around day 20 | |

**Also check**

- [ ] The dates make sense to someone who has been through it. Is 90 days before arrival realistic for the study permit in each country? (IRCC processing times vary by country.)
- [ ] The co-op step reads as optional to students without a co-op, and "Doesn't apply to me" is an obvious way out.
- [ ] Nothing mentions UBCcard, U-Pass or phone plans. They aren't covered yet, so they should not be implied anywhere.
- [ ] **Freshness:** IRCC steps show a "Stale" warning after 30 days. The oldest IRCC check is 2026-09-24, so the pipeline must re-verify the sources before 2026-10-24.

## Part D — Devices, browsers and accessibility

Only real devices can cover these. Every build so far was checked in emulated Chrome, which passed the automated accessibility check with no problems, but that can't see real Safari, real touch or a real screen reader (see also `docs/testing-matrix.md`). Split the rows between us, and run Part B's Guide and Checkboxes sections on each.

| Device and browser | Why it matters | What to watch | Tester |
| --- | --- | --- | --- |
| iPhone, Safari (current iOS) | Different engine from Chrome; most likely device for students | The date picker on Intake; the floating rating button doesn't sit under the home bar; the calendar file opens in Apple Calendar | |
| Android phone, Chrome (mid-range, not a flagship) | Slower phones show layout jumps and slow loads | Mis-taps on the small checkboxes (24×24px); guide loads in under 2 seconds | |
| Mac, Safari | Same engine as iPhone, desktop layout | Date field; phase accordions; calendar download | |
| Windows, Edge | Its own privacy defaults | Nothing blocked by tracking prevention; email sign-up works | |
| Any laptop, Firefox | Third engine, never tested | General layout; calendar download | |
| Campus wifi (not home internet) | Real network conditions | Time until the guide appears; nothing stuck loading | |

**Accessibility spot checks (about 10 minutes, one person)**

- [ ] **Keyboard only** (laptop): Tab reaches both landing buttons first, then every checkbox, link and button in order, with a visible focus outline, including on the dark reminders card
- [ ] **Screen reader:** VoiceOver on iPhone or TalkBack on Android. Phase headings are announced; checkboxes announce what they will do ("Mark as done"); the Next up card makes sense when read aloud
- [ ] **Zoom to 200%** in the browser: nothing overlaps or cuts off, and no sideways scrolling
- [ ] **Large text** on the phone (system setting): buttons and cards still fit
- [ ] **Colour:** Estimated tags, Overdue badges and the dark card are readable in bright light

## Part E — Analytics check

Every tap we watch should show up in the data afterwards. If the note-taker saw a rating submitted and the report doesn't show it, that is silent data loss, which counts as a critical issue. Run the report once after the team pass and once after the participant sessions, with a time window around each block so the two don't mix.

```
cd apps/web
npm run metrics -- --since=2026-10-06T14:00:00-07:00 --until=2026-10-06T17:00:00-07:00
```

Replace the times with the real start and end of the block, including the time zone. The report needs the Supabase keys in `apps/web/.env.local`; anyone who doesn't have them can ask me to run it.

| Event | Fires when | Check against the notes |
| --- | --- | --- |
| landing_view | The landing page opens | One per session |
| level_selected | Graduate or Undergraduate is tapped | Should match landing views if the new button position works |
| intake_field_abandon | Someone leaves Intake with a field empty | Only for people who gave up |
| guide_generated | A guide appears, with load time | One per guide built; load time under 2 seconds |
| step_expanded | "Read more" is opened | Matches what we saw |
| step_checked | A checkbox changes | Count of ticks we saw |
| outbound_click | An official link is opened | Shows which sites people actually visit |
| feedback_submitted | An overall or per-step rating is sent | Every rating we saw, with its reasons |
| calendar_export | The calendar file is downloaded | Every download |
| reminder_opt_in | Email sign-up succeeds | Every sign-up; also appears in the report's opt-in count |
| share_initiated | Share on WhatsApp is tapped | Every share |
| return_visit | A saved guide is reopened later | Script step 8 |

**Keep test data from looking like real sign-ups**

- In the team pass, sign up with an address that is obviously a test (for example yourname+unatest@gmail.com). Afterwards, send me the list and I'll delete those rows. The two real sign-ups from Sep 26 stay.
- With three participants, the report's percentages are not statistics. Use the report only to confirm the data arrives and to see which actions happened.

## Findings, severity and debrief

The dry run is clean when the three participant sessions produce zero Critical findings. Everything else is logged and fixed in priority order before launch.

**Severity scale**

| Severity | Meaning | Examples |
| --- | --- | --- |
| Critical | Blocks calling the dry run clean | A step's source doesn't back up its claim or the link is dead; someone can't get from landing to their guide; one person's ticks or profile show up for another; a rating, tick or sign-up we saw is missing from the data |
| Major | A participant got stuck, needed a nudge, or did the wrong thing | Misread a date as a start date; didn't find the reminders; thought the co-op step applied to them |
| Minor | Wording, layout or polish | A confusing label; a card that looks cramped on one phone |
| Idea | A request or suggestion | "I wish it covered housing" |

**Known limitations: log them only if they cause real confusion, not as bugs**

- Email reminders are stored but not sent yet; sending needs a domain and an email service first.
- Ticks are saved in the browser only, so they don't follow someone to another phone or laptop.
- There's no way to change the arrival date from the guide yet; you have to start over, and a new date starts with no ticks.
- Only 21 countries are listed; anyone else picks the closest match.
- Not covered: housing (pointer links only), UBCcard, U-Pass, phone plans, credit cards, exchange and short-term students.
- The co-op step is shown to everyone, because intake doesn't ask about co-op.

**Findings log**

Add a row per finding while you test. Severity is Critical, Major, Minor or Idea; Status is New, Fixing, Fixed or Won't fix. (The shared doc has these as dropdowns.) Rows 1–15 are from the first dry run on Oct 2, 2026; fixes shipped Oct 11 (`docs/decisions.md` item 26).

| # | Found by | Profile or participant | Device and browser | Screen | What happened (quote if possible) | Severity | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Dry run, Oct 2 | All 5 | Phones | Guide | Too much text at once. "Have mercy on me, I'm just a student." "I would just skip through." Fix: compact step cards, details behind Details | Major | Fixed |
| 2 | Dry run, Oct 2 | Runs 1–3 | | Guide | Order of steps unclear; asked for big step numbers or a schedule. Fix: numbered steps, Next up shows step N of M | Major | Fixed |
| 3 | Dry run, Oct 2 | Runs 1–3 | | Guide | Never reached the reminders at the end of the page. Fix: Remind me button near the top | Major | Fixed |
| 4 | Dry run, Oct 2 | Runs 2 and 3 | | Landing | Unclear it's for international students; one thought he had to upload documents. Fix: headline + "no account, nothing to upload" line | Major | Fixed |
| 5 | Dry run, Oct 2 | Run 1, Run 2, Participant 4 | Phone, Chrome (Participant 4) | All screens | Couldn't tell links, buttons and navigation apart; no logo or way home on inner pages; stepper expected to go back. Fix: logo linking home on every screen, real buttons | Major | Fixed |
| 6 | Dry run, Oct 2 | Run 1, Participant 4 | | Guide | Didn't notice sources or "Last verified"; "How should I trust you?" Links looked unimportant. Fix: "Official source · checked" line and Official page button on every step | Major | Fixed |
| 7 | Dry run, Oct 2 | All 5 | | Return visit | Nobody found their way back to their guide unprompted. Fix: "Welcome back — Continue" on the landing page | Major | Fixed |
| 8 | Dry run, Oct 2 | All 5 | | Guide | Nobody found the checkbox to mark a step done unprompted. Fix: labelled Mark done button | Major | Fixed |
| 9 | Dry run, Oct 2 | Participant 4 | Phone, Chrome | Landing | UBC Student Housing link is broken (404 confirmed). Fix: replaced with three UBC Student Housing pages approved by the product owner (Oct 16) | Major | Fixed |
| 10 | Dry run, Oct 2 | Participant 4 | Phone, Chrome | Intake | Already-arrived students couldn't enter a past arrival date. Fix: up to 30 days back allowed | Major | Fixed |
| 11 | Dry run, Oct 2 | Participant 5 | Phone, Chrome | Intake | Couldn't find the submit button (looked disabled). Fix: always enabled, says what's missing | Minor | Fixed |
| 12 | Dry run, Oct 2 | Run 1 | | Guide | Co-op step was step 1 and confusing: "How should I know if this applies to me?" Fix: moved after the study permit step | Major | Fixed |
| 13 | Dry run, Oct 2 | All 5 | | Guide | Nobody found the rating button unprompted. Not changed in this round | Minor | New |
| 14 | Dry run, Oct 2 | Participant 5, Participant 4 | Phone, Chrome | Guide | Wanted the checklist as a Word or Excel file. Fix for now: Save or print (PDF); Excel/Word logged for later | Idea | Fixed |
| 15 | Dry run, Oct 2 | Various | | Later phases | Topic pages, social proof, plain-language glossary, pictures, more countries, housing, accounts: logged in the decisions log backlog | Idea | New |
| 16 | Analytics check, Oct 11 | — | — | Data (Supabase) | Events stop after Oct 4: the free-tier database paused, so any visits, ratings or email sign-ups between Oct 5 and Oct 11 were lost. Unpaused Oct 11. Needs a plan before launch so it can't pause again | Major | New |
| 17 | | | | | | | |
| 18 | | | | | | | |

**Debrief (30 minutes, same day as the last session)**

1. Any Critical findings? If yes, the dry run isn't clean: agree on the fix and a re-test date.
2. Walk through each participant: what they did unprompted vs. with a nudge.
3. Group the Major findings by screen and pick the top three to fix before launch.
4. Compare the metrics report with the notes (Part E): did every observed action arrive?
5. Decide whether the new button position, the "Aim to do by" dates and the reminders card worked, or need another change.
6. Owners and dates for each fix go in the findings log.
