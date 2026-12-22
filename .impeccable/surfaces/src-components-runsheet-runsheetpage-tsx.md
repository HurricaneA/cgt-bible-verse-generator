---
version: 1
slug: "src-components-runsheet-runsheetpage-tsx"
primary_target: "src/components/runsheet/RunsheetPage.tsx"
related_targets: ["src/App.tsx","src/components/Home.tsx","src/routes.ts"]
---

# Lampstand: Runsheet (a service's timetable, inside the Song book world)

## Scope

- A fourth tool, Runsheet. Each runsheet is one service: its rows, each row's length, who does what on each team, and the start times worked out from the service time. Primary target: `src/components/runsheet/RunsheetPage.tsx`.
- Related targets:
  - `src/App.tsx`: a fourth header tab and the route.
  - `src/components/Home.tsx`: a fourth home entry.
  - `src/routes.ts`: the `runsheet` route.
- Reused as shipped, so the build stays DRY:
  - `DocBar`, with New · Open · Save · ⋯ · Export · Shortcuts, its status tones and its action link.
  - The checklist's .md save, open and auto-save pipeline, and the editable copy embedded in exported files.
  - `Toast`, which is the polite live region and carries one action.
  - `Tabs`, segmented controls, the combobox (song key), `.tray`, the `mdsetup` screen and `blockNav`.
  - The MarginLabel pattern: a field drawn as text over itself.
  - The cloth preview pane.
- New code:
  - `src/styles/runsheet.css`: prototype in `.impeccable/mocks/runsheet/runsheet.css`.
  - `src/lib/runsheet-render.ts`: the canvas landscape A4 page. Prototype in `.impeccable/mocks/runsheet/print.css` and `print.html`.
  - A pure time engine with unit tests.
- Mock: `.impeccable/mocks/runsheet/*.html` (gitignored). Screenshots: `.impeccable/review/runsheet-mock-*.png`.
- People in fixtures and mocks are made up. Real names and phone numbers from the Fluro sheets never go into `src/` or committed fixtures.

## Mode

Operate. The controls are standard web controls. The Song book world lends type, palette, density and its one signature move, the margin column, which here holds the time.

## Audience

- **The person who writes the runsheet**: a service coordinator or media lead. They work at a desk the night before, or on a phone during the week. They make three runsheets for one Sunday (6:00, 7:30 and 10:30am) that share most rows.
- **The teams who read it**: people on stage, audio, media (MM) and lights. They read the landscape A4 PDF or image in WhatsApp, or a printout at the sound desk during the service, often in a dim booth.

## Job

1. Write a service's running order and who does what on each team.
2. Every start time follows from the service time and the lengths, without being typed.
3. A change near the top visibly moves everything below it.
4. Each team gets one landscape page it can read at a glance during the service.

## Constraints

- **Accessibility:**
  - WCAG 2.1 AA in both themes. Measured on the mock: the lowest text ratio is 6.35:1 (the brand line on the cloth). Every page text is 7:1 or better.
  - Colour never carries state alone. Moves are shown in words ("+2 min"), songs by "Key D", and the service start by a rule and words.
- **Colour:**
  - No orange, ember, glow, cream or parchment.
  - Colour never touches the page; only the cloth (header, export view) is green.
  - Fluro's yellow song tint is out.
- **Form:**
  - No gradients, glass, shadows or rounded cards. Radius is 2px, control borders 1.5px, set rules 3px.
- **Motion:**
  - 150 to 250ms state transitions only, and `prefers-reduced-motion` is respected.
- **Build:**
  - No component library and no new tokens. The only runsheet-local custom properties are `--rs-cols`, `--rs-gap` and `--rs-docbar-h`.
  - Hind Madurai only, on screen and in print.
- **Print** follows the Photocopy Rule: #ffffff paper, #111111 ink, #555555 muted, #d6d6d6 rules in both themes.
- **Settled with the user:**
  - The service time is the anchor.
  - One .md file per service, plus "Duplicate for another service…".
  - Team columns are editable; the defaults are People, Audio, MM and Lights.
  - v1 exports landscape A4 as PDF or PNG and offers the songs from the MD checklist.
  - No WhatsApp text in v1.

## Amendments after the mock

Decisions made after the mock: 1–3 by the user after the mock, 4–5 by the user after the build review, and 6 a correction. They override the mock and replace the parts of this brief they touch; those parts below have been rewritten to match.

1. **Tighter rows.**
   - A row with no notes is one line tall. On the wide table the length sits beside the time, not under it, so it adds no height.
   - Target: at 1440×900, at least 12 rows of the 6:00am sheet are visible below the sticky file bar and column heads. Built: 12 of 12, rows 36px.
   - Empty notes (and, stacked, empty cells) show only on the row in hand, at every width.
   - "Add a row" shows only in the section being worked in (`:hover` / `:focus-within`), in the gap under it, so it costs no height. It is always shown on touch and on stacked sheets, and it is always in the Tab order. Enter on a section's last row also adds one.
   - WCAG 2.1 AA and 24px targets are kept.
2. **Changing a saved file's service time is just an edit.** No warning, no auto-save hold, no second status action and no extra DocBar action. The file keeps its name. Duplicate makes the other services. The typing preview and the toast with Undo stay.
3. **Drafts per runsheet.** Each runsheet's browser draft is keyed by its id (`src/lib/runsheet-drafts.ts`), not by Sunday and service time. Duplicate never overwrites another service's draft: it reuses the draft of a runsheet with the same Sunday and service, else makes a new one. New and Open list "On this device" from `listDrafts()`.
4. **The F43 fold is confirmed.** When the service starts on a section's first row, "Service starts" goes in that section's heading line ("WORSHIP 6:00 – 7:15am · service starts here"), on screen and in print, with no separate mark in the margin. The 1.5px service line and SERVICE STARTS over the time are drawn only when the start falls mid-section.
5. **Print rows are one line, and text never shrinks to fit.**
   - In print, as on screen, a row's length sits beside its start time on one baseline, so a row with no notes is one line tall. Notes still wrap below the title.
   - The margin is as wide as the time plus the sheet's longest length.
   - Type sizes for titles, cells and notes stay as they are. There is no fit-to-page scaling. Whether a sheet is one page depends on its content: the 6:00am sheet with no notes is one page. With the mock's notes it is two, because the 13-line Announcements row moves whole to page 2.
   - Page breaks keep their rules: rows never split unless taller than a page, the column heads and "WORSHIP continued" repeat, and the foot and folio stay.
   - The export option "Notes: In full | First 2 lines" is not built and is left for later.
6. **The selected row's scroll margin is kept.** `.rs__row` keeps `scroll-margin-top: 12rem` in `runsheet.css`, so a row selected with the keyboard scrolls clear of the sticky file bar and column heads. (An earlier note said it had been dropped; it hadn't.)

## Direction contract

THESIS: The runsheet is the timetable page of the same song book. The service's times sit in the margin column, where the checklist puts its song numbers. The teams sit in ruled columns across the page. One line across the page marks where the service starts. It refuses two things:

- Fluro's spreadsheet of tinted rows and boxed cells.
- The SaaS timeline of coloured blocks.

The page is black and white; only the cloth has colour.

OWN-WORLD: Inherited unchanged from DESIGN.md (Song book):

- **Light theme:** page #fff, ink #111, muted #555, rules #d6d6d6, control edges #767676, bottle-green cloth #1e4d3a.
- **Dark theme:** page #121212, ink #f2f2f2, cloth #173d2e.
- **Marks:** selection is reversal; primary actions are solid black on the page and white on the cloth; Hind Madurai only.

The runsheet adds no colour and no token. It adds two marks:

1. **The service line:** a 1.5px ink rule across margin and table, with SERVICE STARTS in the margin's small capitals.
2. **The reversed time** of the row in hand, as the checklist reverses the song number it is on.

With the content removed, what is left is the green header, a white page, 3px rules over sections, one thinner rule that crosses the margin, and a margin column of big times.

STORY:

1. The coordinator opens Runsheet and sets it up from "The usual shape". They type 6 as the service time and keep the MD checklist's four songs. The sheet appears with every time counted back and forward from 6:00am.
2. They fill in the people across the rows.
3. They lengthen a song from 5 to 7 minutes. The nine rows under it read "+2 min" beside their new times, and a toast says the runsheet now ends at 7:32am, with Undo.
4. They duplicate the runsheet for 7:30am, clearing the names.
5. "Preview & export" shows the identical landscape page on the cloth. Download PDF, and the teams get it in WhatsApp.

FIRST VIEWPORT: at 1440x900, top to bottom:

1. **Header.** The 56px cloth header with four tabs (Verse images, Tamil converter, MD checklist, and Runsheet as a white box with green text) and the theme toggle.
2. **DocBar.** It sticks on screens at least 64rem wide and 40rem tall. It shows "Sunday, 6 December 2026 · 6:00am", the occasion, and `Runsheet_2026-12-06_0600.md` with its saved status. On the right: New, Open, Save, ⋯, Export (solid black) and Shortcuts. Then a 3px rule.
3. **Bar.**
   - The Edit | Preview & export switch.
   - The summary "Service starts 6:00am  Runs 5:45 – 7:30am  Tamil Fellowship Church". Facts are parted by space, not dots.
   - "Edit details ›" and "Duplicate for another service…".
4. **Column heads.** They stick under the DocBar. TIME is right-aligned over the times in the 9rem margin; DETAIL, PEOPLE, AUDIO, MM and LIGHTS are in-place inputs in margin small caps. The column-editor icon is in the tools column, with a 1px hairline under the table.
5. **PRE SERVICE.**
   - A 3px rule, the name in set capitals, and "5:45 – 5:55am · 10 min".
   - Its row: 5:45am at 21px bold tabular (am at 13px) with "10 min" at 13px muted beside it, on one 36px line. Then "Atmosphere Music" at 16px bold, and the team cells at 14px.
6. **SERVICE**, then **WORSHIP**:
   - The service line, with SERVICE STARTS over 6:00am.
   - "Ratchagar Piranthare Key D" and the next songs, each with its key.
   - The row in hand has its time reversed and its fields boxed.

FORM: Operate inside the established Song book world. No new world and no concept-seed roll. Disciplines:

- One time engine.
- The margin is the clock.
- Times are derived, never stored twice.
- Nothing is labelled twice.

Decisions, each with its reason:

- **The margin carries the time.**
  - What it shows:
    - The start time is large: 21px bold tabular, with am/pm at 13px and no space.
    - The length is small: 13px/600 muted.
    - On the wide table the margin is 9rem: the time right-aligned in its 4.75rem, the length beside it on the same line (amendment 1). Stacked, the length goes under the time; on phones the margin is 72px and times are 16px.
  - Why: the margin is the world's signature. A runsheet is read by time first, as the band reads by song number.
  - How it is built: the time is a real text field whose resting face is drawn over it in the timetable's figures, the MarginLabel precedent. Focus shows the field's own text.
- **The row in hand reverses its time** (white on ink), as the checklist's song number does. Its fields show their 1.5px boxes. At rest, fields read as printed text until hover.
- **The anchor is the service line, not a box.**
  - What it shows: a 1.5px ink rule across the whole row, margin included. Row hairlines never reach the margin, so this one reads as different. SERVICE STARTS sits in margin small caps over the time; on a phone it takes two lines.
  - Why not a box: the first mock boxed the time in 2px ink, which is exactly the focus ring, and the critique read it as focus.
  - Help: the label is a toggletip button. It says rows above count back from the service time, rows below follow on, and how to move the line.
  - Moving it:
    - By pointer: a row's ⋯ menu "Service starts here", a menuitemradio checked on the current anchor.
    - By keyboard: select the row (Esc) and press S.
    - Either way the service time stays and the times recount. A toast says "The service now starts at Enthan Kaalgal. Rows above it count back from 6:00am." with Undo.
  - Default anchor: the first song from the MD checklist, else the first row.
- **The time engine.**
  - `start(row) = service + offset(row) − offset(anchor)`, where offset is the sum of the lengths before the row.
  - Rows with no length add nothing; sections add nothing.
  - A section's range runs from its first start to its latest end.
  - The file stores lengths, the anchor and the service time. Times are written into the .md for people reading it, but are always recomputed on open, so they can never disagree.
  - Checked against the Fluro 6:00am sheet: 5:45, 5:55, 6:00, 6:05, 6:10, 6:16, 6:21, 6:26, 6:30, 6:35, 7:05 and 7:15, ending 7:30.
- **Typing a time on any row moves the whole sheet** (the user's decision).
  - The difference is added to the service time.
  - Every row moves by the same amount, so no row carries a delta. The shared toast says it once: "Every row moved 1 h 30 min later. The service now starts 7:30am. [Undo]".
  - The summary shows "Service starts 7:30am (was 6:00am)".
  - Before committing, the field shows a live preview, but only while the typed value differs from the current one. On a wide screen it is a ruled tip under the field, out of the flow: "Enter moves every row 5 min later. The service would start 6:05am." The tip goes once the change is applied or undone, and it is never shown just for moving through the fields (F39).
    - On phones the tip is hidden, because it would cover the row's own fields. The field's `aria-describedby` and the toast carry the message instead.
    - The length field uses the same slot for a parse echo: "1 h 30 min".
  - The DocBar title follows the content ("· 7:30am").
  - **A saved file's service time is just an edit** (amendment 2). Linked to a file, auto-save carries on into the same file, which keeps its name (`Runsheet_2026-12-06_0600.md` can hold the 7:30am service). In browser-only mode it saves to this runsheet's own draft. No warning, hold or second status action: Duplicate is how the other services are made.
- **Moved times.**
  - When a length, an insert, a delete or a move changes some rows' starts:
    - Each moved row shows "+2 min" or "−2 min" in bold ink: words, not colour, and no underline. On the wide table it sits in the length's slot beside the time (the length shows again when the mark goes, or on the row in hand); stacked, it has its own line in the margin.
    - The delta stays until the next edit or for 10 seconds.
    - The summary adds "(+2 min)" beside Runs.
  - Entrance: a 240ms fade with a 4px slide. Under `prefers-reduced-motion`, the app's global rule (base.css) cuts animation to about 0.01ms, so the delta and the toast appear at once with no slide. This was measured on the mock with the media feature emulated.
  - The shared toast is the polite announcement: "Enthan Kaalgal is now 7 min. The 9 rows after it moved 2 min later; the runsheet ends at 7:32am. [Undo]".
  - ⌘Z and ⇧⌘Z undo and redo every edit.
  - The per-row deltas are `aria-hidden`; the toast carries the meaning once rather than nine times.
- **The wide layout (container 60rem and over) is a full-width table.**
  - Grid: `margin 9rem | gap | Detail 2.6fr | n × 1fr | tools`.
  - At 1024, long cells wrap to two lines, which is accepted.
  - Export is its own view ("Edit | Preview & export") at every width, not the checklist's side pane.
    - Why: a 540px pane beside the table would leave Detail about 250px at 1440 and about 150px at 1280, and would fail at 1024. A landscape page shrunk into 540px is unreadable.
    - The DocBar's Export switches to Preview and focuses Download.
  - The DocBar (compact: the service and occasion share a line) and the column heads stick on screens at least 64rem wide and 40rem tall; rows scroll under them.
  - With 5 or 6 columns, the table stacks once a team column would fall under 6rem. The app sets the class from a ResizeObserver, since the threshold depends on the column count.
- **Phones (390, 360) and narrow windows stack.**
  - Under a 60rem container, each row becomes margin and title, with the team cells under it. Each cell has its name in margin small caps, right-aligned, as checklist part names are.
  - At 34rem and under the margin is 72px and times are 16px.
  - Empty notes and empty cells show only on the row in hand; one line each would double a phone's sheet. The row grows below the touched field, never above it.
  - The header's four tabs take a second cloth row at 30rem and under, a quarter each, and the brand name returns.
  - Shortcuts are hidden under 64rem.
  - No horizontal overflow at 390 or 360 on any mock page; scrollWidth equals clientWidth everywhere.
- **Rows.**
  - Sections: a 3px rule, the name in set small caps edited in place, "5:45 – 5:55am · 10 min", a ⋯ menu, "Add a row" under each (shown as amendment 1 says), and "Add a section" at the foot.
  - Songs:
    - A song row has a title and "Key D", the checklist's key combobox. In print, "Key D" follows the title. No tint.
    - A row becomes a song by import or from ⋯ "Make this a song".
  - A row with no length is a time-only marker, such as Commitment Song at 7:15. The next row starts at the same time. Its length field is blank at rest, with the placeholder "length" only in hand.
  - Notes: 14px under the title, line breaks kept.
    - Empty notes show only on the row in hand, at every width (amendment 1): the row grows below its title when taken in hand.
    - Long notes fold to six lines with "Show all N lines" when not in hand.
    - Print shows all.
- **Setup** reuses `mdsetup`:
  - **Heading and lede:** "Set up the runsheet", with a lede that says times count from the service time.
  - **Open a saved runsheet:** a .md file, or a PDF or PNG carrying the editable copy.
  - **Start with:** Blank | The usual shape | Copy of the 6:00am. The last is named after the open runsheet and hidden when none is open.
  - **Fields:**
    - Sunday (date).
    - Service time: one combobox listing this church's services, learned from saved runsheets, with the hint "This church: 6:00am, 7:30am or 10:30am". A segmented control beside it would be two controls for one value.
    - Occasion and Church, both optional.
  - **Songs:**
    - The source is named: "From the MD checklist on this device for Sunday 6 December." Then the checkbox "Add its 4 songs to Worship", the numbered list with keys, and "starts the service" on the first.
    - When no checklist is found: "No MD checklist for Sunday 6 December on this device." [Open the MD's checklist…], which takes its .md file or the PDF or image the MD sent, plus "Or skip this…".
  - **Errors:** a bad time shows the shared field error under the field: "Type a time like 6, 7:30 or 10.30am." Create runsheet stays enabled. Pressing it focuses the invalid field and keeps the error, rather than making a sheet with no times (F46).
  - **Summary:** a live line, "13 rows in 4 sections. Runs 5:45 – 7:30am; the service starts at 6:00am."
  - **Actions:** Create runsheet / Keep the current one.
- **One draft per runsheet (F38, amendment 3).**
  - The checklist keeps one browser draft (`useChecklist`, a single key). The runsheet must not copy that.
  - Each runsheet's draft is keyed by its id in `src/lib/runsheet-drafts.ts`, with a pointer to the current one.
  - New and Open list what is on this device, grouped by Sunday: "On this device: 6 Dec · 6:00am, 10:30am".
  - Duplicate and New reuse the draft of a runsheet with the same Sunday and service time (Undo restores it), else make a new one, so they never overwrite another service's work. A changed service time is an edit of this runsheet's own draft (amendment 2).
  - The draft store is a small module, so the checklist can move to per-Sunday drafts later.
- **Duplicate for another service…** is a tray under the bar, the same primitive as the column tray.
  - Service time: this church's other services plus Other…; the current one is left out.
  - People column: Keep the names | Clear the names. Clear is the default because people differ between services. The hint says it empties the People column only.
  - "Other…" reveals the time combobox.
  - When a service already has a runsheet on this device, its option reads "7:30am · made". The line becomes "Replaces the 7:30am runsheet already on this device.", and the button "Replace the 7:30am runsheet" (F40).
  - With no other service known yet, the time field shows on its own instead of a one-option "Other…".
  - The hint says what comes across.
  - It names the file: "Saves as Runsheet_2026-12-06_0730.md, a new file. The 6:00am runsheet stays as it is, in its own file and on this device."
  - In browser-only mode the line reads "Both stay on this device. Save downloads each as its own .md."
  - The button is [Make and open the 7:30am runsheet]. Where the File System Access API exists it opens a save picker with that name; elsewhere it makes the new draft and Save downloads it. The new runsheet then opens, with a toast and [Back to 6:00am].
- **Time and length fields.**
  - Times accept:
    - `6`, `6am`, `6 pm`, `6:30`, `6.30`, `630`, `0630`, `18:30` and `6:30p`, in any case, with or without the space.
    - Without am/pm, 1–12 resolves to whichever of am or pm is nearer the row's current time, so "7:15" near 6am is 7:15am. This answers the "1:30" ambiguity.
    - 13–23 is read as 24-hour.
    - Times are shown as `6:00am`.
  - Lengths accept:
    - `5`, `5m`, `5 min`, `5 mins`, `90`, `1h`, `1h30` and `1:30` (= 90 min).
    - They are shown as `5 min` or `1 h 30 min`. Empty means no length; the range is 0–600.
  - The length field is a spinbutton: ↑/↓ change it by 1 and Shift by 5. On touch it uses `inputmode=decimal`, not numeric, because the numeric keypad has no ":". It has no stepper buttons, because typing a number is quicker than tapping. "1.30" also reads as 1 h 30 min, matching "10.30am" in time fields (F44).
  - Invalid input gets `aria-invalid`, the danger edge, and the same message in the floating tip. Esc restores the field.
- **The column editor.**
  - Names are edited in place in the sticky head, like section names.
  - The icon opens a tray to rename, move ("Move MM up", "Move MM down", with "Top to bottom here is left to right on the sheet"), remove with an Undo toast, and add, up to 6.
  - Time and Detail are fixed.
  - Columns belong to the file. A checkbox, "Use these columns for new runsheets", makes them the default.
- **The keyboard model is the checklist's, through `blockNav`:**
  - Enter moves through title → key (songs) → length → notes → each team cell → a new row's title.
  - ⇧Enter is a line break in notes and cells.
  - ↑/↓ leave a field at its first or last line. The length field is the exception: there they step the length.
  - Esc selects the row. With a row selected:
    - ↑/↓ and Home/End move between rows.
    - Enter edits.
    - Delete removes it, with Undo.
    - Alt+↑/↓ moves it, and the times recount.
    - S makes it the service start.
  - Esc again selects the section.
  - ⌘S saves, ⌘O opens, and ⌘Z/⇧⌘Z undo and redo.
  - The Shortcuts panel lists all of these.
- **The export view** is the cloth, full width.
  - On the left, a sticky 20rem column:
    - "Preview and export".
    - A segmented control: PDF · A4 landscape | Image · A4 landscape.
    - "Landscape A4 at 300 DPI, lossless…".
    - Download PDF (white primary) and Share….
    - "A row is never split across pages unless it’s taller than a page; the column heads repeat on each page."
    - The editable-copy note.
  - On the right, the white pages up to 72rem wide, with the page count under them.
  - No WhatsApp text in v1.
- **The landscape A4 page** is 1123×794 at 96 DPI and is rendered at 300 DPI.
  - **Page padding:** 40, 48 and 52px.
  - **Header** (page 1 only):
    - "6:00am service · Sunday, 6 December 2026" at 24px, with the date at weight 500.
    - The occasion bold, then the church muted, at 13px.
    - "Runsheet · Runs 5:45 – 7:30am".
  - **Column heads:** 10px small caps over a 1px hairline, repeated on every page.
  - **Sections:** a 3px ink rule and 11px caps with the range. A section that runs on reads "WORSHIP continued".
  - **Rows:**
    - Time 15px bold with am at 10.5px.
    - Length 10.5/600 muted, beside the time on its baseline (amendment 5).
    - Title 13.5/700, then the key at 12/700.
    - Notes and cells 12/500 at line height 1.45, line breaks kept.
    - 1px hairlines between rows.
  - **The service line:** a 1.5px rule across, with SERVICE STARTS in 10px caps over the time and length, only when the start falls mid-section (amendment 4).
  - **Running foot:** "6:00am service · Sunday, 6 December 2026 · Runsheet" at 10px muted, with the folio "1 / 2" at the right.
  - **Breaks:** rows never split unless taller than a page; then they split at a line, marked "continued".
  - Black and white only.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review against this brief and the mock's screenshots, the canvas page matched to print.html, the time engine under unit tests, and a Runsheet section in DESIGN.md"

## Open decisions

- **The service line or the boxed time.** The mock now uses the line, because the box was the focus ring. Confirm with the user before building.
  - When the service starts on a section's first row (the usual case), the line sits about 35px under the section's 3px rule and can read as a second heading (F43). Recommended: in that case fold the words into the section line ("WORSHIP 6:00 – 7:15am · service starts here") and draw the rule only when the start falls mid-section. **Confirmed by the user: amendment 4.**
- **The MD checklist on another device.** The songs are found only if the checklist is on this device. Otherwise the user opens the MD's .md, PDF or PNG, which works because exports embed the editable copy. Recommended: keep it so for v1, with no sync.
- **Long notes in print.** Print shows notes in full; the Announcement row's 13 lines push it to page 2. Recommended: keep it in full, since teams read notes aloud, and let rows split only when taller than a page. **Decided by the user: amendment 5** (one-line rows, no shrinking to fit; "Notes: In full | First 2 lines" left for later).
- **Still open from the critique (P2):**
  - The case where an edit before the anchor makes the earlier rows count back. It is handled by the engine and shown as "−2 min", but not mocked.
  - "Make this a song" lives only in the ⋯ menu.
  - No song numbering beside the key.
  - A row taller than a page is not mocked.
  - Column names are editable in two places, the head and the tray.
  - The "Update songs from the MD checklist…" dialog (match by title, summary, Undo) is not mocked.
  - The SERVICE STARTS label doesn't look pressable at rest.
  - The SERVICE section name sits beside SERVICE STARTS; consider renaming the default section "Welcome".
  - No suggestions or fill-down for repeated values.
  - No table semantics for screen readers.
  - Forced-colors mode is unchecked.
  - Page 1 ends early because the 13-line Announcement row moves to page 2.
- **Mock:** `.impeccable/mocks/runsheet/` (editor, editor-moved, editor-typing, editor-shift, editor-duplicate, editor-columns, export, setup, setup-nosongs and print). Screenshots: `.impeccable/review/runsheet-mock-*.png`.
