---
version: 1
slug: "src-components-checklist-checklistpage-tsx"
primary_target: "src/components/checklist/ChecklistPage.tsx"
related_targets: ["src/App.tsx","src/components/Home.tsx"]
---

# Lampstand: Song book redesign (MD checklist first, whole app shell)

## Scope

- Replacement visual world for the whole app (Lampstand, church tools for a Tamil worship team), replacing the undocumented code-defined "lamplight" world (ember orange, flame, soot panel).
- Primary target: the MD checklist route (`src/components/checklist/ChecklistPage.tsx`). Related: the app shell header (`src/App.tsx`) and the home screen (`src/components/Home.tsx`). The verse-images flow and the converter are restyled through tokens and primitives only.
- Phase A (foundation): tokens, Hind Madurai, primitives, shell header, home, mark and favicon, PRODUCT.md brand paragraph. Phase B: the checklist reorganization and the export renderers. Phase C: finish review and DESIGN.md.

## Mode

Operate. Standard web controls; the world lends type, palette, density and one signature move (the margin column) only.

## Audience

Church media volunteers and the band's music director (MD), on a phone during the week or at a desk the night before Sunday. The band reads the exported PDF or image in WhatsApp, or a photocopy of it, at rehearsal under fluorescent tubes.

## Job

Write Sunday's running order as quickly as a list, and see that what you type is already the band's print-sharp sheet; share it without hunting for the button.

## Constraints

- WCAG 2.1 AA in both themes; body text and placeholders at 4.5:1 or better; colour never the sole carrier of state.
- No orange, ember, terracotta, glow, cream, beige or parchment ground. Colour never on the page: only the cloth regions (app header, export pane) carry the green.
- No gradients, glass, icon tiles, shadows or decorative motion; 150 to 250ms state transitions; `prefers-reduced-motion` respected.
- Behaviour, copy, routes, ARIA and the keyboard model stay as they are. No component library.
- Verse-image PNGs (canvas.ts) keep Tharmini and Arial.

## Direction contract

THESIS: The MD checklist is the band's own page of the church song book. It is a black-and-white page set like a Tamil lyric book, with song numbers and section names in the margin, inside one bottle-green cloth cover. It refuses both the category's lamplight-and-soot slab with a glowing amber button and the church-SaaS grid of blue rounded cards. Colour never touches the page.

OWN-WORLD: Page #ffffff, ink #111111, muted #555555, rules #d6d6d6, control borders #767676. Bottle-green bookcloth #1e4d3a (text on cloth #ffffff / #c4d6cc) is the only colour: it is the cover, the app header and the export pane field. Dark theme: page #121212, ink #f2f2f2, cloth #173d2e. Primary actions are solid black on the page and solid white on the cloth. Selection is black reversal (white on black). Remember is a ruled box with the word. 2px radii, 1.5px black control borders, 3px black rules over each set, no shadows. Hind Madurai for Latin and Tamil. With the content removed: a green cover band and side field, a white page, thick black rules, and a margin column of big numerals.

STORY: The MD sees the service as a song-book page: each song's number in the margin, the one they are in reversed, the part names in the margin in small capitals. They type parts as a list, keyboard only. They see the identical page, numbers and margin included, on the green cover beside them. They share it from that pane. What prints is exactly the black-and-white page, so a photocopy loses nothing.

FIRST VIEWPORT: At 1440x900. Top: a 56px green cloth header (outlined mark, "Lampstand Church tools", tabs, the current tab a white box with green text, theme toggle). Editor column (1fr, 32px padding), top to bottom: file bar with name and save status, then New and Open, then Save and Export (solid black); a 3px black rule; a details row with "SUNDAY" in the 96px margin and the date, occasion and church fields; key hints indented to the text column; the PRAISE set heading in tracked small caps under a 3px rule; Song 1 with a 48px reversed "1" in the margin, an 18px bold name over a 1.5px rule, the key select, and part rows with right-aligned small-cap labels in the margin and boxed notes (focused note: 2px black outline with offset); Song 2 with a plain "2" and its section rows as plain text. Right: a 540px green pane with white outline tabs, the format segmented control, Share (white) and Download, the detail line, the Chord sheet chip, Copy as WhatsApp text, then the white A4 preview (about 480px) in the same margin-column layout.

FORM: candidate 1 of 7 (Tamil song book), taken as IMPECCABLE'S PICK over the dealt candidate 5; seed:b467d1371a636d21. The user chose the pick card on the decision page with no steer. Disciplines carried as the builder's judgement, not contract terms: one numbering, the same in the editor, the PDF and the WhatsApp text; columns never move; nothing labelled twice.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions

- Copy is unchanged: the details field stays labelled "Sunday" (the sketch's "Date" relabel is not taken); every key hint KeyHints lists today stays.
- The MD editor's behaviour work is briefed separately (UX-REORG-SPEC); this contract only fixes the look.
- Sketch: `.impeccable/mocks/decision/model-pick.html` (code-led; no comp).
