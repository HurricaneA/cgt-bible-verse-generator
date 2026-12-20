---
name: Lampstand
description: Church tools for a Tamil congregation; the MD checklist is the band's own page of the song book, inside one bottle-green cloth cover.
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
---

# Design System: Lampstand

## Overview

**Creative North Star: "The Band's Page of the Song Book"**

Lampstand is set like a Tamil church lyric book: a black-and-white page of ink on white, grey hairline rules, heavy black rules over each set, and a margin column on the left that carries each song's big number and each part's name in small capitals. That page sits inside one bottle-green bookcloth cover. The cover is the app header and the export pane, and it is the only colour in the product. With the content removed, what remains is a green band and side field, a white page, thick black rules and a column of numerals.

The system is built for operating, not for persuading. Standard web controls carry the work; the world lends them only type, palette, density and one signature move (the margin column). Primary actions are solid ink on the page and solid white on the cloth. Whatever is selected is a reversal: an ink box with page-coloured text, always with a check, a weight or a word beside it so colour never carries state alone. The exported PDF and image are the same page, margin and numbering included, so a photocopy at rehearsal loses nothing.

It replaced an earlier, undocumented "lamplight" world (ember orange primary, warm-soot file bar, amber flame accents). That palette is gone; several of its token names survive as aliases that now resolve to ink or cloth.

**Key Characteristics:**
- Black-and-white page, one bottle-green cloth; colour never on the page.
- A margin column of numerals and small-capital part names, the same in the editor and the print.
- Heavy 3px ink rules over sets; 1.5px ink rules under song names; 1px grey rules between rows.
- Reversal for selection, ink outline for secondary, underlined ink text for quiet actions.
- Square blocks, 2px controls, no shadows, no gradients, no glass.
- One family, Hind Madurai, for Latin and Tamil.

## Colors

A monochrome page bound in a single deep bottle-green cloth; everything else is ink, grey, or a reversal.

### Primary
- **Bottle-Green Cloth** (#1e4d3a; dark theme #173d2e): the cover. Only the app header and the export/preview pane are cloth. Text on it is white (#ffffff) or the pale cloth grey-green (#c4d6cc light, #b9cfc2 dark) for outlines and secondary words. Hover on cloth controls lifts to #2b5e49 (dark #245140).

### Neutral
- **Ink** (#111111; dark #f2f2f2): text, the primary action fill on the page, the 3px and 1.5px rules, focus rings, the reversal box. Hover on a solid ink button is #3a3a3a (dark #cfcfcf).
- **Page** (#ffffff; dark #121212): the ground of the editor and of every exported sheet.
- **Muted Ink** (#555555; dark #a8a8a8): secondary text and placeholders, held to 4.5:1.
- **Page Well** (#f6f6f6; dark #1a1a1a): read-only fields and wells.
- **Page Hover** (#ededed; dark #262626): hover fill on ghost, secondary and list items; the band behind the current section in the chord-sheet Markdown.
- **Rule Grey** (#d6d6d6; dark #333333): 1px hairlines between rows and around light frames.
- **Control Edge** (#767676; dark #8a8a8a): 1.5px resting border of inputs, steppers and file pills (at least 3:1 on the page). Hover turns it ink.

### Status
- **Crimson Error** (#b42318, ink #a11d13; dark #ff8a7f / #ffa49b): only what went wrong, always with an icon and words. On the cloth it becomes #ffcbc5.
- **Success Green** (#1d6b3f; dark #6fcf97; on cloth #b5ecc8): save confirmation text only.

### Legacy aliases
`--primary*`, `--flame*` resolve to ink; `--accent*` (Remember notes) resolves to ink with no fill; `--brand-*` is the cloth; `--mark-*` draws the logo (green tile, white pages and flame). Keep the names working; do not reintroduce a hue through them.

### Named Rules
**The Cloth Only Rule.** Colour lives on the cloth and nowhere else: the header and the export pane are green; the page, its controls and every export are black, white and grey.

**The Reversal Rule.** Selection is drawn as an ink box with page-coloured text (on the cloth, a white box with green or ink text) and always carries a second sign: a check, a heavier weight, or the word itself.

**The Photocopy Rule.** Exports use only the light page values (paper #ffffff, ink #111111, muted #555555, rule #d6d6d6), in both themes, so a black-and-white photocopy loses nothing.

## Typography

**UI and Tamil Font:** Hind Madurai (Indian Type Foundry), self-hosted from @fontsource at 400, 500, 600 and 700, falling back to ui-sans-serif and system-ui. Its Latin is Hind and its Tamil was drawn to match, so one family sets both scripts at one colour and size. **Mono:** ui-monospace, SF Mono, Menlo, Consolas, used only for hex values and Markdown syntax hints.

**Verse-image raster faces (canvas only):** Tharmini (self-hosted via `@font-face` in `src/styles/base.css`, file `src/font/Tharmini.ttf`) sets the Tamil, and Arial (Helvetica, sans-serif fallback) sets the English. They are used only by the verse-image canvas renderer in `src/lib/canvas.ts`. They are a product constraint, not a UI face: the projected verse slides keep the congregation's established Tamil face, and the English stays a system face so the canvas never waits on a webfont (only Tharmini is awaited before rasterising). Never use either in the UI, the checklist renderer or the chord-sheet renderer. Those use Hind Madurai only.

A fixed rem scale at a ratio of about 1.13 (13, 14, 15, 16, 18, 21, 24, 30, plus a 34px numeral); product UI never uses fluid headings. Body sets lining numerals; counts and slider values set tabular numerals. Tamil needs room above and below, so leading never drops under 1.2.

### Hierarchy
- **Numeral** (700, 34px, line-height 1): the song number in the margin, centred in a 48px square.
- **Headline** (700, 30px, 1.2, -0.005em): page titles on Home and setup.
- **Title** (700, 18px, 1.35): a song's name on the page, and pane titles.
- **Body** (400, 15px, 1.5): UI body and notes. Prose runs at 16px.
- **Body Small** (400 to 600, 14px): segmented options, chips, menu items, toasts.
- **Label** (600, 13px, 1.35): field labels, hints, detail lines.
- **Set Caps** (700, 13px, 0.14em tracking, uppercase): a set's name under its 3px rule.
- **Margin Caps** (700, 12.5px, 0.05em, uppercase, right-aligned): part names in the margin; 11.5px at middle widths and 11px with 0.02em on a phone. The print sets the same capitals at 0.08em tracking.
- **Verse-Image Tamil / Verse-Image English** (Tharmini / Arial, sized by the user's slider in the canvas): verse-image PNGs only, never DOM text.

### Named Rules
**The One Family Rule.** Hind Madurai sets every word of the UI and the exports, Latin and Tamil alike. The verse-image canvas is the single exception and keeps Tharmini and Arial.

**The Capitals Are Labels Rule.** Tracked capitals appear only where the song book uses them: set names and part names in the margin, and sample labels inside Home's artifact previews. Never as a decorative line above a heading.

## Layout

The checklist route uses the window's full width. Above 64rem (1024px) it is two columns: the page (minmax(0, 1fr), 32px side padding, its left edge aligned with the header's brand, content capped at 58rem) and the cloth pane (clamp(440px, 38vw, 560px), sticky under the header, scrolling on its own). Below 64rem one side shows at a time, switched by a two-tab control under the file bar. The shell elsewhere caps at 76rem (85rem on the checklist) with 32px top and 72px bottom padding.

Every row on the page shares one grid so columns never move: `margin | gap | text | gap | tools`, with the margin at 120px (104px at middle widths, 72px on a phone), a 16px gap, the text column, an 8px gap and a 36px tools column. The file bar is sticky on wide screens and closes with a 3px ink rule. Sets are separated by 40px and open under a 3px rule; songs within a set by 24px; parts by 4px. Songs head at a 48px minimum height; controls are 40px (32px small, 36px tabs and chips).

Spacing is a 4px base (4, 8, 12, 16, 20, 24, 32, 40, 56, 72) varied for rhythm rather than applied uniformly.

### Named Rules
**The Margin Column Rule.** Song numbers and part names live in the left margin, right-aligned against the text, in the editor, the PDF, the A4 image and the phone image alike. The export margin is 100px on A4 and 70px on the phone format.

## Elevation & Depth

Flat. Nothing floats on a soft shadow. `--shadow-sm` and `--shadow-md` are empty shadows (`0 0 #0000`); the one "raised" state, a dragged song, cue or part, and menus and listboxes, are drawn with a 1.5px ink edge (`--shadow-lg: 0 0 0 1.5px var(--ink)`, white on the cloth). Depth is expressed by rules and by the green cloth sitting beside the white page.

**Shadow Vocabulary**
- `--shadow-lg` (`0 0 0 1.5px var(--ink)`): a lifted block during drag; an outline, not a shadow.
- Chosen swatch: `0 0 0 2px var(--bg), 0 0 0 4px var(--ink)`, an ink ring outside a page-coloured gap.

### Named Rules
**The Rule Not Shadow Rule.** Separation is drawn with ink rules (3px over a set, 1.5px under a song name, 1px grey between rows), never with a drop shadow.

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
Page fill, 1.5px Control Edge border, 2px radius, 40px tall, 12px inline padding. Hover turns the edge ink; focus adds the 2px ink ring at 2px offset; invalid turns the edge crimson with an icon-and-words error below. Placeholders are Muted Ink at full opacity. Notes are auto-growing textareas. On the page, a song's name and a section's note read as plain text until hovered (edge appears) or focused (ink edge).

### Navigation
- **Header tabs (on cloth):** white words; the current tool is a reversal, a white box with green text at 700.
- **Pane tabs (Checklist / Chord sheet):** white words on the cloth, the current one over a 3px white underline, a faint cloth rule under the row.
- **Page tabs and the narrow Edit/Preview switch:** ink-outlined, the current one a reversal.

### Segmented control and chips
A 1.5px ink-outlined row with 1px ink dividers; the checked option is a reversal with a check mark. On the cloth the checked option is instead outlined in white with a check and a heavier weight, no fill, so the white fill stays reserved for the primary action. Chips are 36px, ink-outlined; pressed is a reversal with a check (a plus when off).

### Menus, listboxes, toasts
Menus and the combobox list are page-filled boxes with a 1.5px ink edge and a 4px pop-in at 180ms. The keyboard's current item is a reversal; that is its focus mark. Toasts are reversals (ink box, page text) at the bottom right; tone is carried by the icon's shape and the words, never by colour.

### Signature: the song block
The song's number sits in the 48px margin square at 34px bold; when the song has focus or is selected the square reverses. The name is a 18px bold title over a 1.5px ink rule spanning the text and tools columns, with the key as words and a "..." menu in the tools column. Part rows put their type in Margin Caps, right-aligned, as a picker you can type into (its chevron shows on focus or on touch); the note is a boxed input beside it. A chord-sheet section row is plain text over a 1px rule until touched, and the section being worked on shows its margin name reversed.

### Signature: the set heading
A 3px ink rule, then the set's name in Set Caps occupying the margin, the song count in Muted Ink, and the set's tools at the right.

### The cloth context
`.on-cloth` remaps the page tokens to the cloth's so every primitive works unchanged: ink becomes white, the page becomes green, the primary becomes white with ink text, the focus ring becomes white. `.md-paper` inside the cloth restores the page values for the sheet preview and the Markdown field.

## Do's and Don'ts

### Do:
- **Do** keep colour on the cloth (#1e4d3a, dark #173d2e) only: the header and the export pane.
- **Do** draw selection as a reversal (ink box, page text) with a check, weight or word beside it.
- **Do** put song numbers and part names in the margin column, right-aligned, in the editor and every export.
- **Do** separate with ink rules: 3px over a set, 1.5px under a song name, 1px #d6d6d6 between rows.
- **Do** keep controls at 2px corners and 1.5px edges, and blocks square.
- **Do** use the 2px ink focus ring at 2px offset on the page and the 2px white ring on the cloth.
- **Do** keep transitions between 150ms and 240ms on state only, and honour `prefers-reduced-motion` (every animation collapses to a near-instant crossfade).
- **Do** hold body text and placeholders at 4.5:1 and control edges at 3:1 in both themes.
- **Do** render exports with the light page values in both themes, in Hind Madurai.
- **Do** reuse the primitives in `src/styles/ui.css`; there is no component library.

### Don't:
- **Don't** reintroduce orange, ember, terracotta, amber, glow, cream, beige or parchment grounds.
- **Don't** tint the page: no coloured fills, badges or accents on the white page.
- **Don't** use drop shadows, gradients, glass or blur; the only "shadow" is a 1.5px ink edge.
- **Don't** put a tracked-capital line above a heading as decoration; capitals are labels in the margin and set headings only.
- **Don't** let colour carry state alone; crimson errors always come with an icon and words.
- **Don't** change the verse-image canvas (canvas.ts) away from Tharmini and Arial.
- **Don't** fill a second button white on the cloth; white fill means the one primary action there.
