---
name: Lampstand
description: Church tools for a Tamil congregation; the MD checklist and the runsheet are pages of one song book, inside one bottle-green cloth cover.
colors:
  page: "#ffffff"
  page-well: "#f6f6f6"
  page-hover: "#ededed"
  ink: "#111111"
  ink-hover: "#3a3a3a"
  muted-ink: "#555555"
  rule-grey: "#d6d6d6"
  control-edge: "#767676"
  bottle-green-cloth: "#1e4d3a"
  cloth-hover: "#2b5e49"
  on-cloth: "#ffffff"
  on-cloth-muted: "#c4d6cc"
  cloth-paper-hover: "#dde8e1"
  song-row: "#dcebe2"
  table-line: "#b8b8b8"
  crimson-error: "#b42318"
  crimson-error-ink: "#a11d13"
  success-green: "#1d6b3f"
  dark-page: "#121212"
  dark-page-well: "#1a1a1a"
  dark-page-hover: "#262626"
  dark-ink: "#f2f2f2"
  dark-muted-ink: "#a8a8a8"
  dark-rule: "#333333"
  dark-control-edge: "#8a8a8a"
  dark-cloth: "#173d2e"
  dark-on-cloth-muted: "#b9cfc2"
  dark-song-row: "#1b2d24"
  dark-table-line: "#454545"
typography:
  numeral:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 700
    lineHeight: 1
  headline:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.005em"
  title:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.35
  body:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "lnum"
  body-small:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.35
  set-caps:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.14em"
  margin-caps:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.78125rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.05em"
  margin-time:
    fontFamily: "Hind Madurai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "tnum, lnum"
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  verse-image-tamil:
    fontFamily: "Tharmini, sans-serif"
  verse-image-english:
    fontFamily: "Arial, Helvetica, sans-serif"
rounded:
  sm: "2px"
  md: "2px"
  lg: "4px"
  pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-6: "24px"
  space-8: "32px"
  space-10: "40px"
  space-14: "56px"
  space-18: "72px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.ink-hover}"
  button-primary-on-cloth:
    backgroundColor: "{colors.on-cloth}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-primary-on-cloth-hover:
    backgroundColor: "{colors.cloth-paper-hover}"
  button-secondary:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.page-hover}"
  button-ghost:
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "40px"
  button-small:
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "32px"
  input:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "40px"
  tab-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  header-tab-selected:
    backgroundColor: "{colors.on-cloth}"
    textColor: "{colors.bottle-green-cloth}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  segmented-option-checked:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    padding: "0 16px"
    height: "37px"
  chip-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.sm}"
    height: "36px"
  song-number-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    typography: "{typography.numeral}"
    rounded: "{rounded.sm}"
    size: "48px"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.sm}"
    padding: "12px 8px 12px 16px"
  app-header:
    backgroundColor: "{colors.bottle-green-cloth}"
    textColor: "{colors.on-cloth}"
    height: "56px"
  export-pane:
    backgroundColor: "{colors.bottle-green-cloth}"
    textColor: "{colors.on-cloth}"
    padding: "24px 32px 40px 24px"
  runsheet-section-band:
    backgroundColor: "{colors.bottle-green-cloth}"
    textColor: "{colors.on-cloth}"
    typography: "{typography.set-caps}"
    height: "36px"
  runsheet-row:
    height: "36px"
  runsheet-song-row:
    backgroundColor: "{colors.song-row}"
    textColor: "{colors.ink}"
    height: "36px"
  runsheet-time-in-hand:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    typography: "{typography.margin-time}"
    rounded: "{rounded.sm}"
    padding: "3px 4px 2px"
---

# Design System: Lampstand

## Overview

**Creative North Star: "The Band's Page of the Song Book"**

Lampstand is set like a Tamil church lyric book: a black-and-white page of ink on white, grey hairline rules, heavy black rules over each set, and a margin column on the left that carries each song's big number and each part's name in small capitals. That page sits inside one bottle-green bookcloth cover. The cover is the app header and the export pane, and its green is the product's one colour. With the content removed, what remains is a green band and side field, a white page, thick black rules and a column of numerals. The runsheet is the same book's timetable page: its margin carries each row's start time where the checklist carries song numbers, and the teams sit in ruled columns across the page. It is also the one page with colour on it: a band names each section and a pale tint marks each song, in the cloth's green until the user chooses other colours.

The system is built for operating, not for persuading. Standard web controls carry the work; the world lends them only type, palette, density and one signature move (the margin column). Primary actions are solid ink on the page and solid white on the cloth. Whatever is selected is a reversal: an ink box with page-coloured text, always with a check, a weight or a word beside it so colour never carries state alone. The exported PDF and image are the same page, margin and numbering included, so a photocopy at rehearsal loses nothing.

It replaced an earlier, undocumented "lamplight" world (ember orange primary, warm-soot file bar, amber flame accents). That palette is gone; several of its token names survive as aliases that now resolve to ink or cloth.

**Key Characteristics:**
- Black-and-white page, one bottle-green cloth; colour never on the page, except the runsheet's section bands and song rows, whose colours the user may change.
- A margin column of numerals (song numbers, or a runsheet's start times) and small-capital labels, the same in the editor and the print.
- Heavy 3px ink rules over sets; 1.5px ink rules under song names; 1px grey rules between rows, and between a runsheet's columns.
- Reversal for selection, ink outline for secondary, underlined ink text for quiet actions.
- Square blocks, 2px controls, no shadows, no gradients, no glass.
- One family, Hind Madurai, for Latin and Tamil.

## Colors

A monochrome page bound in a single deep bottle-green cloth; everything else is ink, grey, or a reversal, except the runsheet's pale song rows. The runsheet's three colours (bands, song rows and lines) are defaults the user may change.

### Primary
- **Bottle-Green Cloth** (#1e4d3a; dark theme #173d2e): the cover. Only the app header, the export/preview pane and, by default, the runsheet's section bands are cloth. Text on it is white (#ffffff) or the pale cloth grey-green (#c4d6cc light, #b9cfc2 dark) for outlines and secondary words. Hover on cloth controls lifts to #2b5e49 (dark #245140).
- **Song Row** (#dcebe2; dark #1b2d24; `--song-row`): the default fill of a song's row on the runsheet, a pale tint of the cloth, used for nothing else. Ink on it is 15.3:1 (dark 13.0:1), Muted Ink 6.0:1 (dark 6.1:1).

### Neutral
- **Ink** (#111111; dark #f2f2f2): text, the primary action fill on the page, the 3px and 1.5px rules, focus rings, the reversal box. Hover on a solid ink button is #3a3a3a (dark #cfcfcf).
- **Page** (#ffffff; dark #121212): the ground of the editor and of every exported sheet.
- **Muted Ink** (#555555; dark #a8a8a8): secondary text and placeholders, held to 4.5:1.
- **Page Well** (#f6f6f6; dark #1a1a1a): read-only fields and wells.
- **Page Hover** (#ededed; dark #262626): hover fill on ghost, secondary and list items; the band behind the current section in the chord-sheet Markdown.
- **Rule Grey** (#d6d6d6; dark #333333): 1px hairlines between rows and around light frames.
- **Table Line** (#b8b8b8; dark #454545; `--table-line`): the default colour of the runsheet's 1px lines between rows and columns, a step darker than Rule Grey so they show on the song tint too.
- **Control Edge** (#767676; dark #8a8a8a): 1.5px resting border of inputs, steppers and file pills (at least 3:1 on the page). Hover turns it ink.

### Status
- **Crimson Error** (#b42318, ink #a11d13; dark #ff8a7f / #ffa49b): only what went wrong, always with an icon and words. On the cloth it becomes #ffcbc5.
- **Success Green** (#1d6b3f; dark #6fcf97; on cloth #b5ecc8): save confirmation text only.

### The runsheet's colours
The user may choose three colours for the runsheet: its section bands, its song rows and its table lines. Bottle-Green Cloth, Song Row and Table Line above are the defaults. `src/lib/runsheet-colors.ts` holds them and works out every shade drawn from a choice, for the screen and the PDF alike; `SheetRoot` puts those on the runsheet's root as custom properties, so `--song-row` and `--table-line` exist only there. One choice serves every runsheet in the browser (localStorage `tamil-bible-runsheet-colors`, holding only what was changed); it isn't part of a runsheet or its file.
- **Words on a band** are white or ink, whichever stands out more, and its secondary words, hover, danger colour and focus ring follow. A few mid-tones give neither 4.5:1, so the band is drawn a shade further from its words.
- **A band about as pale as the page** (under 1.5:1) gets a table line above and below it.
- **A song row** is drawn as chosen while words read on it: ink at 7:1, Muted Ink at 4.5:1, a field's edge at 3:1. A stronger colour is mixed with white until they do, and the tray says so. White is no colour.
- **The dark theme** draws darker shades of the same hues: every band is dark with white words, a song row is about as strong as the default tint, and a line stands as far from the dark page as the chosen one does from white. Print always uses the light shades.

### Legacy aliases
`--primary*`, `--flame*` resolve to ink; `--accent*` (Remember notes) resolves to ink with no fill; `--brand-*` is the cloth; `--mark-*` draws the logo (green tile, white pages and flame). Keep the names working; do not reintroduce a hue through them.

### Named Rules
**The Cloth Only Rule.** Colour lives on the cloth: the header and the export pane are green; the page, its controls and every export are black, white and grey. The runsheet is the one exception: its section bands, song rows and lines take the user's colours, by default the cloth, a pale tint of it and a grey, on screen in both themes and in print. The header and the export pane stay green whatever is chosen. The MD checklist and the chord sheets stay black and white.

**The Reversal Rule.** Selection is drawn as an ink box with page-coloured text (on the cloth, a white box with green or ink text) and always carries a second sign: a check, a heavier weight, or the word itself.

**The Photocopy Rule.** Exports use only the light page values (paper #ffffff, ink #111111, muted #555555, rule #d6d6d6), in both themes, so a black-and-white photocopy loses nothing. The runsheet adds the light theme's band (#1e4d3a, white words), song tint (#dcebe2) and table line (#b8b8b8), or the colours chosen in their place, also in both themes. In grey the default band is dark, a song pale and every other row white, so a photocopy still tells them apart; with any colours a band has its name in capitals and a song its key.

## Typography

**UI and Tamil Font:** Hind Madurai (Indian Type Foundry), self-hosted from @fontsource at 400, 500, 600 and 700, falling back to ui-sans-serif and system-ui. Its Latin is Hind and its Tamil was drawn to match, so one family sets both scripts at one colour and size. **Mono:** ui-monospace, SF Mono, Menlo, Consolas, used only for hex values and Markdown syntax hints.

**Verse-image raster faces (canvas only):** Tharmini (self-hosted via `@font-face` in `src/styles/base.css`, file `src/font/Tharmini.ttf`) sets the Tamil, and Arial (Helvetica, sans-serif fallback) sets the English. They are used only by the verse-image canvas renderer in `src/lib/canvas.ts`. They are a product constraint, not a UI face: the projected verse slides keep the congregation's established Tamil face, and the English stays a system face so the canvas never waits on a webfont (only Tharmini is awaited before rasterising). Never use either in the UI, the checklist renderer or the chord-sheet renderer. Those use Hind Madurai only.

A fixed rem scale at a ratio of about 1.13 (13, 14, 15, 16, 18, 21, 24, 30, plus a 34px numeral); product UI never uses fluid headings. Body sets lining numerals; counts and slider values set tabular numerals. Tamil needs room above and below, so leading never drops under 1.2.

### Hierarchy
- **Numeral** (700, 34px, line-height 1): the song number in the margin, centred in a 48px square.
- **Margin Time** (700, 21px, line-height 1, -0.01em, tabular lining figures): a runsheet row's start time in the margin, with am/pm at 13px 700 and no space ("6:00am"). 16px (am/pm 11px) at a 34rem container and under; 15px with 10.5px am/pm in print.
- **Headline** (700, 30px, 1.2, -0.005em): page titles on Home and setup.
- **Title** (700, 18px, 1.35): a song's name on the page, and pane titles.
- **Body** (400, 15px, 1.5): UI body and notes. Prose runs at 16px.
- **Body Small** (400 to 600, 14px): segmented options, chips, menu items, toasts.
- **Label** (600, 13px, 1.35): field labels, hints, detail lines.
- **Set Caps** (700, 13px, 0.14em tracking, uppercase): a set's name under its 3px rule; a runsheet section's name on its band.
- **Margin Caps** (700, 12.5px, 0.05em, uppercase, right-aligned): part names in the margin; 11.5px at middle widths and 11px with 0.02em on a phone. The print sets the same capitals at 0.08em tracking.
- **Verse-Image Tamil / Verse-Image English** (Tharmini / Arial, sized by the user's slider in the canvas): verse-image PNGs only, never DOM text.

### Named Rules
**The One Family Rule.** Hind Madurai sets every word of the UI and the exports, Latin and Tamil alike. The verse-image canvas is the single exception and keeps Tharmini and Arial.

**The Capitals Are Labels Rule.** Tracked capitals appear only where the song book uses them: set and section names, part names and a stacked runsheet's cell names in the margin, the runsheet's column heads and its SERVICE STARTS mark, and sample labels inside Home's artifact previews. Never as a decorative line above a heading.

## Layout

The checklist route uses the window's full width. Above 64rem (1024px) it is two columns: the page (minmax(0, 1fr), 32px side padding, its left edge aligned with the header's brand, content capped at 58rem) and the cloth pane (clamp(440px, 38vw, 560px), sticky under the header, scrolling on its own). Below 64rem one side shows at a time, switched by a two-tab control under the file bar. The shell elsewhere caps at 76rem (85rem on the checklist) with 32px top and 72px bottom padding.

Every row on the page shares one grid so columns never move: `margin | gap | text | gap | tools`, with the margin at 120px (104px at middle widths, 72px on a phone), a 16px gap, the text column, an 8px gap and a 36px tools column. The file bar is sticky on wide screens and closes with a 3px ink rule. Sets are separated by 40px and open under a 3px rule; songs within a set by 24px; parts by 4px. Songs head at a 48px minimum height; controls are 40px (32px small, 36px tabs and chips).

The runsheet route also uses the full width, but its export is a separate view (Edit | Preview & export) at every width rather than a side pane, so the table keeps the window. Its grid is `margin 9rem | Detail 2.6fr | n × 1fr team columns | 36px tools` with a 16px gap, and the last 4.25rem of Detail is the key's slot; the margin is 7.5rem stacked and 72px (8px gap) at a 34rem container and under. The table stacks (team cells under the detail, each named in margin caps) under a 60rem window or when a team column would fall under 6rem; a ResizeObserver sets `data-layout`, because the threshold depends on the column count (4 by default, at most 6). The DocBar, compacted, and the column heads stick under the header when the window is at least 64rem wide and 40rem tall. The runsheet-local custom properties are `--rs-cols`, `--rs-gap` and `--rs-docbar-h`, and the table's colours (see Colors).

The header holds four tools. At 47.5rem and under the "Church tools" descriptor goes; at 44rem and under the tabs take their short labels (the full label stays the accessible name); at 30rem and under the tabs take a second row of the cloth, a quarter each, and the brand's name returns.

Spacing is a 4px base (4, 8, 12, 16, 20, 24, 32, 40, 56, 72) varied for rhythm rather than applied uniformly.

### Named Rules
**The Margin Column Rule.** Song numbers, start times and part names live in the left margin, right-aligned against the text, in the editor, the PDF, the A4 image and the phone image alike. The checklist's export margin is 100px on A4 and 70px on the phone format; the runsheet's pages size theirs to the time plus the sheet's longest length.

## Elevation & Depth

Flat. Nothing floats on a soft shadow. `--shadow-sm` and `--shadow-md` are empty shadows (`0 0 #0000`); the one "raised" state, a dragged song, cue or part, and menus, listboxes, trays and toggletips, are drawn with a 1.5px ink edge (`--shadow-lg: 0 0 0 1.5px var(--ink)`, white on the cloth). Depth is expressed by rules and by the green cloth sitting beside the white page.

**Shadow Vocabulary**
- `--shadow-lg` (`0 0 0 1.5px var(--ink)`): a lifted block during drag; an outline, not a shadow.
- Chosen swatch: `0 0 0 2px var(--bg), 0 0 0 4px var(--ink)`, an ink ring outside a page-coloured gap. A swatch with a name (the runsheet's Colours) is 28px, 40px on touch, and when chosen holds a check in a reversal box instead, so a ring round it is only ever focus.

### Named Rules
**The Rule Not Shadow Rule.** Separation is drawn with ink rules (3px over a set, 1.5px under a song name, 1px grey between rows) and, on the runsheet, with section bands and a ruled table; never with a drop shadow.

## Shapes

Controls share a 2px radius; the two framed panels of the verse-image tool (the sheet frame and the controls panel) use 4px. Blocks on the page (sets, songs, parts, cues) are square, and their focus ring is square too. The pill radius exists for the spinner and slider thumb only. Borders are 1.5px on controls, 3px for heavy rules, 1px for hairlines and inner dividers of segmented controls. The Remember note is a 2px ink-ruled box around the note with the word set beside it in a reversal.

## Components

### Buttons
Ink and paper, nothing else. Height 40px (32px small, 36px icon), 16px inline padding, 2px radius, 1.5px border, 600 weight at 15px.
- **Primary:** solid ink, page-coloured text; hover #3a3a3a. On the cloth it becomes solid white with ink text (hover #dde8e1). One primary per region: Export in the file bar, Download in the pane.
- **Secondary:** page fill with an ink outline; hover fills Page Hover.
- **Ghost:** underlined ink text (1px, thickening to 2px on hover) with a Page Hover fill. Used for "Add part", "Add song", "Import sheet", "Copy as WhatsApp text".
- **Danger:** crimson fill, page text; used only in confirmations.
- **Disabled:** 45% opacity, not-allowed cursor. Loading shows a 1em currentColor spinner.

### Inputs
Page fill, 1.5px Control Edge border, 2px radius, 40px tall, 12px inline padding. Hover turns the edge ink, but only under `(hover: hover)`: on touch, `:hover` sticks to the last field tapped and would leave its edge dark; focus adds the 2px ink ring at 2px offset; invalid turns the edge crimson with an icon-and-words error below. Placeholders are Muted Ink at full opacity. Notes are auto-growing textareas. On the page, a song's name and a section's note read as plain text until hovered (edge appears) or focused (ink edge).

### Navigation
- **Header tabs (on cloth):** four tools (Verse images, Tamil converter, MD checklist, Runsheet) in white words; the current tool is a reversal, a white box with green text at 700. Narrow widths shorten the labels and then wrap the tabs to a second cloth row (see Layout).
- **Pane tabs (Checklist / Chord sheet):** white words on the cloth, the current one over a 3px white underline, a faint cloth rule under the row.
- **Page tabs and the narrow Edit/Preview switch:** ink-outlined, the current one a reversal.

### Segmented control and chips
A 1.5px ink-outlined row with 1px ink dividers; the checked option is a reversal with a check mark. On the cloth the checked option is instead outlined in white with a check and a heavier weight, no fill, so the white fill stays reserved for the primary action. Chips are 36px, ink-outlined; pressed is a reversal with a check (a plus when off).

### Menus, listboxes, toasts
Menus and the combobox list are page-filled boxes with a 1.5px ink edge and a 4px pop-in at 180ms. The keyboard's current item is a reversal; that is its focus mark. A choice of one in a menu is a `menuitemradio`: the current one shows a check in place of its icon and sets its words at 700. Toasts are reversals (ink box, page text) at the bottom right in a polite live region; tone is carried by the icon's shape and the words, never by colour. A toast stays 4s, 7s when it carries an action. `toast()` returns an id and `useDismissToast()` takes a toast down early, when what it says or offers no longer holds.

### Forced colours
Forced colours drop fills, and with them every reversal. Under `forced-colors: active` the chosen tab, the checked segmented option, the active combobox option and the keyboard's menu item take Highlight / HighlightText, and mask-drawn checks are filled with CanvasText. The runsheet's own rules follow the same principle (see its section).

### Signature: the song block
The song's number sits in the 48px margin square at 34px bold; when the song has focus or is selected the square reverses. The name is a 18px bold title over a 1.5px ink rule spanning the text and tools columns, with the key as words and a "..." menu in the tools column. Part rows put their type in Margin Caps, right-aligned, as a picker you can type into (its chevron shows on focus or on touch); the note is a boxed input beside it. A chord-sheet section row is plain text over a 1px rule until touched, and the section being worked on shows its margin name reversed.

### Signature: the set heading
A 3px ink rule, then the set's name in Set Caps occupying the margin, the song count in Muted Ink, and the set's tools at the right.

### Signature: the runsheet
The service's timetable, set as a page of the same book: one time engine, times derived from the service time and the lengths and never typed twice.
- **The margin is the clock.** Each row's start time sits in the margin in Margin Time, right-aligned in a 4.75rem slot, with its length (13px 600 Muted Ink, "5 min", "1 h 30 min") beside it on the same line on the table; stacked, the length goes under the time. The time is a real text field; at rest the figures are drawn over it (the MarginLabel precedent) and focus shows the field's own text. A row with no length is a time-only marker.
- **Rows are one line.** A row with no notes is 36px (a 32px line, 3px of padding and the 1px line under it), so at least 12 rows show at 1440×900 under the sticky bar and heads. Title 16px 700, cells and notes 14px. Empty notes, and empty cells on a stacked sheet, show only on the row in hand; notes longer than six lines fold with "Show all N lines".
- **The table is ruled** in 1px Table Line: under the column heads and under every row, the full width of the table, margin included, and down between Time, Detail and each team column, from the heads through every row of a section. No line parts a title from its key. Stacked, only the lines under the rows stay.
- **Sections** are coloured bands, by default the cloth, across the whole table, margin and time column included, as tall as a row (36px; 40px on touch), with no column line through them. A band holds the section's name in Set Caps, white (ink on a pale band) and edited in place, and a ⋯ menu in the band's colours. A section has no time of its own, so its band shows no start, range or length: its rows carry on from the ones before it.
- **Songs** have their whole row tinted, margin included; every other row stays plain. The key sits in a slot of its own at the right end of Detail, under a KEY head, as the letter alone ("Bb", 700) in the checklist's key picker, so the letters line up down the sheet. Every title wraps before the slot; notes run under it. A song with no key leaves the slot blank until its row is in hand. Stacked there are no heads, so the word "Key" stands before the letter, and on a phone both go under the title.
- **Adding.** On the table every band has "Add a row" at its right end. "Add a row" and "Add a section" also sit in the 26px gap under the section being worked in (`:hover` / `:focus-within`), always in the Tab order; stacked and on touch they always show. Under the last section only "Add a row" does, since the foot of the page has "Add a section". Stacked, the band drops its own "Add a row", so the name has the line up to the ⋯. The band's ⋯ offers "Add a row" and "Add a section below"; a row's ⋯ offers "Start a section here", which puts a band above it and takes that row and the ones after it, up to the next section. A new section takes focus in its name, starts with one empty row unless it was put above some, and moves no time.
- **The service start.** When the service starts on a section's first row, the section's band says so (a clock and SERVICE STARTS HERE in margin caps; on a phone, under the name) and the row draws nothing. When it starts mid-section, the row carries a 1.5px ink rule across margin and table, where every other row's line is a grey hairline, with SERVICE STARTS in margin caps over the time. The words are a toggletip explaining how to move it; the row's ⋯ "Service starts here" is a checked menuitemradio on the current start, and S moves it from the keyboard.
- **The row in hand** reverses its time figures (ink box, page text) and shows its fields' 1.5px boxes. At rest, fields read as printed text until hovered.
- **The selected row** (Esc) is in hand, so its time is reversed, and it gets a 2px ink bar in the gutter beside the grip. Never a box round the row: a box would take in the service rule and read as the focus ring. On the service-start row the bar and the grip start below the SERVICE STARTS words. `scroll-margin-top: 12rem` keeps a selected row clear of the sticky bar and heads.
- **Moved times.** After an edit, each row whose start moved shows "+2 min" or "−2 min" in 13px 700 ink in the length's slot (its own line when stacked), `aria-hidden`, until the next edit or 10 seconds; it enters with a 240ms fade and 4px slide, and under reduced motion with a fade only, which the global rule collapses to an instant change. The summary adds the end time's move, and one toast says what moved, with Undo.
- **Toasts and Undo.** An edit's toast Undo is history's undo (⌘Z), one step; a new edit replaces the toast, and the toast is dismissed as soon as the sheet is anything other than what its edit made (undone, redone over or edited again). Focus returns to the row or section that came back.
- **Touch.** Hover-revealed tools are gated by `(hover: hover) and (pointer: fine)`. On touch the grip and ⋯ show only on the row in hand or with focus (they stay in the page and the Tab order); "Add a row" and "Add a section" are always shown under each section, 40px tall on the table and 32px stacked; hover edges never appear.
- **Duplicate for another service…** is a tray under the bar with a 1.5px ink edge: the church's other service times as a segmented control plus "Other…" (a time field alone when no other is known; "· made" marks a time that already has a runsheet), and "People column: Keep the names | Clear the names", Clear by default, with a hint that it empties that column only. One line always says what Make does: the new file's name and that the current runsheet stays as it is, or "Replaces the 7:30am runsheet already on this device.", or in browser-only mode "Both stay on this device. Save downloads each as its own .md." The primary names its result: "Make and open the 7:30am runsheet" or "Replace the 7:30am runsheet".
- **Colours** is a tray under the bar too, opened from "Colours", between "Edit details" and "Duplicate for another service…"; one tray is open at a time. It holds a small sample of the table, since on a phone the tray pushes the sheet off the screen, then Sections, Songs and Lines, each a colour field with its hex and six named swatches, the default first (Songs ends in "No colour"). A change shows at once on the sheet, in the sample and in the export preview. It isn't an edit of the runsheet: there's nothing to save and ⌘Z leaves it alone. "Back to the usual colours" puts the defaults back, with Undo in its toast. A hint says the colours are this device's, for every runsheet on it.
- **Export** is the cloth at full width: a sticky 20rem column (two segmented controls, the page "Landscape | Portrait" over the format "PDF | Image", then the format's detail, Download as the white primary, Share) beside the white pages, landscape up to 72rem wide and portrait no larger than the paper (794px), with the page count under them when there is more than one. Both choices are remembered. On portrait a line under the buttons says what it took: "Fits on one page.", "Fits on one page, with the text at 91%." or "Too long for one page, so it runs to 3 at full size."
- **The A4 page** (1123×794 landscape, 794×1123 portrait, at 96 DPI, rendered at 300 DPI) follows the Photocopy Rule, with the colours chosen for the runsheet; those given here are the defaults. Page 1 opens with "6:00am service · Sunday, 6 December 2026" at 24px (date at 500), the occasion and church at 13px, and "Runsheet · Runs …". The table is the screen's: 1px #b8b8b8 lines under the heads and rows and between the columns, column heads in 10px caps repeated on every page (KEY only when a song has one), sections as #1e4d3a bands with the name in white 11px caps and no time, song rows tinted #dcebe2, keys lined up in a slot as wide as the sheet's widest. A section that runs on reads "WORSHIP continued". Rows are one line: time 15px 700 (am 10.5px) with the length beside it on its baseline, title 13.5px 700, key 12px 700, notes and cells 12px 500 at 1.45, line breaks kept. Rows never split unless taller than a page, which then splits between lines and continues with "continued" in the margin. The service rule and 10px SERVICE STARTS appear only mid-section; otherwise "· SERVICE STARTS" joins the band. The running foot (service, date, "Runsheet", 10px muted) sits on every page, with a "1 / 2" folio when there is more than one.
- **Landscape never shrinks its text**: padding 40/45/52px, Detail 2.4 to each team column's 1, and as many pages as the content needs.
- **Portrait is for having the service on one page.** Padding 32/28/48px, and no column narrower than its longest word while the page has room for them all. If the sheet doesn't fit, its columns trade width to make the rows shorter; then all of it but the foot is drawn smaller, by the least that fits, down to 80%. If 80% isn't enough it goes back to full size and takes the pages it needs. Its files end in `_portrait`.
- **Forced colours.** The section bands lose their fill and take a 1.5px CanvasText edge; the service rule is redrawn in CanvasText and the table's lines in GrayText; the reversed time becomes CanvasText on Canvas; the selected row's bar is Highlight; the time field keeps a CanvasText edge with its own text hidden, so the drawn figures stay legible. The Colours tray's named swatches and sample keep their own colours, since they are what is being chosen.

### The cloth context
`.on-cloth` remaps the page tokens to the cloth's so every primitive works unchanged: ink becomes white, the page becomes green, the primary becomes white with ink text, the focus ring becomes white. `.md-paper` inside the cloth restores the page values for the sheet preview and the Markdown field. A runsheet's section band is the same context on the page, with `--brand-*` set to the band's own shades on `.rs__sechead` only, so its name, buttons, menu and focus ring take the colour that reads on it by themselves and the header and the export pane stay green.

## Do's and Don'ts

### Do:
- **Do** keep colour on the cloth (#1e4d3a, dark #173d2e) only: the header, the export pane and, on the runsheet alone, its section bands, with its song rows in the pale tint (#dcebe2, dark #1b2d24). The user may choose other colours for the runsheet; the product never does.
- **Do** draw selection as a reversal (ink box, page text) with a check, weight or word beside it.
- **Do** put song numbers and part names in the margin column, right-aligned, in the editor and every export.
- **Do** separate with ink rules: 3px over a set, 1.5px under a song name, 1px #d6d6d6 between rows; the runsheet uses section bands and 1px lines (#b8b8b8 by default).
- **Do** keep controls at 2px corners and 1.5px edges, and blocks square.
- **Do** use the 2px ink focus ring at 2px offset on the page and the 2px white ring on the cloth.
- **Do** keep transitions between 150ms and 240ms on state only, and honour `prefers-reduced-motion` (every animation collapses to a near-instant crossfade).
- **Do** hold body text and placeholders at 4.5:1 and control edges at 3:1 in both themes, whatever colours are chosen for the runsheet: take its shades from `lib/runsheet-colors.ts`, never from a hex in the CSS or the renderer.
- **Do** render exports with the light page values in both themes, in Hind Madurai.
- **Do** reuse the primitives in `src/styles/ui.css`; there is no component library.
- **Do** gate hover-only edges and reveals behind `(hover: hover)`, so a tap never leaves a box behind.

### Don't:
- **Don't** reintroduce orange, ember, terracotta, amber, glow, cream, beige or parchment grounds.
- **Don't** tint the page: no coloured fills, badges or accents on the white page. The runsheet's section bands and song rows are the only ones.
- **Don't** use drop shadows, gradients, glass or blur; the only "shadow" is a 1.5px ink edge.
- **Don't** put a tracked-capital line above a heading as decoration; capitals are labels in the margin and set headings only.
- **Don't** let colour carry state alone; crimson errors always come with an icon and words.
- **Don't** change the verse-image canvas (canvas.ts) away from Tharmini and Arial.
- **Don't** fill a second button white on the cloth; white fill means the one primary action there.
- **Don't** mark a place or a selection with a 2px ink box; that is the focus ring. Use a rule, a reversal or a gutter bar.
