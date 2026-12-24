# Product

## Platform

web

## Users

Church media volunteers preparing a service in advance — typically the night before or on a Sunday morning, at home or in the media room, with enough time to get the result right rather than merely acceptable. They are not designers and not necessarily technical, but they are careful: the output goes on a screen in front of a congregation, so a wrong verse or a clipped line is a visible mistake.

Their job is to turn a scripture reference into finished image assets and get those assets into the software that will actually display them. The tool's output lands in **ProPresenter** (full-slide images and transparent lower-third overlays) and in **OBS / vMix** for livestream overlays. Filenames and ordering therefore matter as much as the pixels, because the next step is always an import into another program.

The **music director** (MD) of the worship band is the second user. During the week, mostly on a phone, they prepare a checklist for Sunday: the running order, each song's key, how it starts, ends and moves into the next, and the cues the band mustn't miss. The checklist goes to the band as a PDF or image in WhatsApp and is read at rehearsal, so it has to be sharp, printable, and legible on a phone. Songs change almost every week; the *shape* of the service does not.

## Product Purpose

**Lampstand** ("Church tools"): the tools a Tamil worship team needs to prepare a Sunday service. The name and mark come from Psalm 119:105, "Your word is a lamp to my feet": an open Bible with a lamp burning over it. A home screen shows each tool by what it makes; the tools themselves keep their own addresses (`#images`, `#converter`, `#checklist`).

- **Verse images.** Turn a Tamil scripture reference into ready-to-project images. Two output formats: a full 16:9 slide, and a transparent lower-third overlay sized for a 1920×1080 frame.
- **Tamil converter.** A Unicode ↔ Bamini converter for the legacy Tamil encodings that older church presentation setups still require.
- **MD checklist.** The music director builds Sunday's band checklist blank or from a remembered skeleton, adding only the parts worth noting. It types like a list: each part is a block (a type you can type to pick, then the note), Enter goes to the next block or makes one, Enter twice starts the next song, and ↑/↓ move between fields. Its working file is plain Markdown (Open / Save), auto-saved to that file where the browser allows it (Chrome and Edge on a computer) and kept in the browser everywhere else. For the band it exports as a lossless 300 DPI PDF or PNG (A4 or phone-width), or as WhatsApp text. Like draw.io's editable exports, every PDF and PNG also carries the checklist itself, so it can be opened again and edited. A song can also carry its **chord sheet**: the MD drops in the song's chordsheet PDF (or picks the week's PDFs at setup, first PDF to song 1), and it's read in the browser by Sengine's converter (mupdf's WASM, in a worker; nothing is uploaded). The sheet's sections then become note rows on the song card, its Markdown can be edited directly in the preview pane, and both stay in step: the title is the song's name, the key picker transposes every chord, and a note written for a section or line prints to the right of it. Most PDFs don't name their sections, so the import guesses (the block that opens with the song's title is the chorus) and each section row has a picker to correct it. The card's **Add section** builds the song's running order: a section sung again ("Chorus again", printed "As above" with its note) or a cue between sections (Interlude, Tag, a Note). The card and the sheet's Markdown follow each other: working on a section in one marks it in the other. The sheet lives inside the checklist's own file (a fenced `chordsheet` block in the .md, and the embedded copy in PDFs and PNGs), and the band's export adds each sheet's pages after the checklist. Only Sengine's code is copied into Lampstand (`npm run sync:sengine`), never its song library: every sheet here comes from a PDF the MD brings.

Success is a volunteer going from "Psalms 119:1-30" to a correctly named, correctly ordered set of PNGs in their presentation software, without having to think about the tool.

## Positioning

The one tool that renders Tamil scripture in the legacy encodings church presentation software still expects, and hands back assets already named for the import.

## Brand Personality

Plain and exact, like the church song book. The tool is used by volunteers, not operators — it should explain itself, name things in plain language, and never punish a wrong click. Its look comes from the Tamil song books the congregation sings from: a black-and-white page with each song's number and its parts named in the margin, inside a single bottle-green cloth cover. Colour stays on the cover, the header and the export pane, and never on the page, so what the band prints or photocopies is exactly what the director sees. The runsheet is the one exception: a band of the same green carries each section's name and a pale tint of it marks the songs, on screen and in print, so the teams can tell them apart at a glance. It never uses lamplight, ember, glow, or a dark slab with one bright button. Warmth is carried by the Tamil type, plain words and the care taken over the printed sheet, never by a tinted background or ornament.

Its voice is a calm colleague: it tells you what will happen before it happens, and what went wrong in terms of what to do next.

## Anti-references

- **Generic AI SaaS.** Gradient heroes, glassmorphism, identical rounded cards in a grid, purple-to-blue everything.
- **Churchy clip-art warmth.** Sunbeam stock photography, script faces, dove iconography, beige-and-gold parchment surfaces. The subject is sacred; the tool is not.
- **Sterile enterprise admin.** Grey tables, default form controls, dead-flat surfaces, no hierarchy.
- **Overdesigned and animation-heavy.** Scroll-jacking, decorative motion, flourish for its own sake.

Corollary, since two of these pull against "warm": warmth must never be expressed as a cream, sand, beige, or parchment background. The surface stays neutral; the brand colors and the spacing carry the warmth.

## Design Principles

- **The flow is the interface.** A volunteer should be able to read the page top to bottom and know what to do next without being told. Order the screen by the order of the work: format, then passage, then export.
- **Show the artifact, not a description of it.** Choices that change the output are previewed as the output. A transparent overlay is shown over a transparency backdrop, never over white.
- **Name things for where they are going.** The export is not a file, it is an import into ProPresenter. Filenames, ordering, and formats are part of the product, not an afterthought.
- **Never punish a wrong click.** Every destructive or lossy action is reversible or confirmable. Errors say what to do next, not what the parser rejected.
- **Earned familiarity.** Standard affordances behave in standard ways. Nothing is reinvented for flavor; the tool disappears into the task.

## Accessibility & Inclusion

WCAG 2.1 AA. Body text meets 4.5:1 against its background and placeholder text is held to the same bar, not the muted-grey default. Every custom control (combobox, slider, tabs, segmented choice, toast) carries correct roles, keyboard operation, and a visible focus ring. All motion has a `prefers-reduced-motion: reduce` alternative. Color is never the sole carrier of state — selection and error are also marked by shape, icon, or text.
