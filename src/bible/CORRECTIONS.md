# Corrections to the source text

This folder is the Tamil Union (O.V.) Bible from [aruljohn/Bible-tamil](https://github.com/aruljohn/Bible-tamil) (MIT). Its copy had damaged UTF-8 in 22 verses (Tamil letters turned into Greek, Cyrillic and other characters) and a few stray marks, which showed up on verse slides as garbled letters. These were repaired on 17 December 2026.

How each repair was decided:

- **Byte pattern.** A Greek letter here is the intended Tamil letter shifted by exactly 0x800 (ύ is ், ο is ி, Ι is ங, and so on), so most letters are recoverable from the damage itself. Characters ending in byte A0 lost their letter; each sits where only one consonant fits.
- **The rest of this Bible.** Every repaired word, or its stem and ending, occurs elsewhere in the text. Numbers 7:79 is now word for word the offering formula of the other tribes (for example 7:73).
- **Another copy.** christsongs.in shares this digitization but has hand-repaired 2 Corinthians 5:16, Proverbs 21:16 and Mark 13:7; it agrees with these repairs.
- **House style.** This Bible marks speech with a colon and என்று, never quotation marks, so stray quote marks were removed rather than replaced; `; ஆனாலும்` is its usual form (272 times, against 5 for `. ஆனாலும்`).

Square brackets (1 John 5:7–8, Colossians 1:14) are part of the translation and stay. The Tharmini font has no bracket glyph, so the converter draws them as parentheses.

`node scripts/check_bible.mjs` (run before every build) rejects damaged text, so a re-imported copy with these errors won't build. Make changes here, then run `npm run build:bible`; never edit `src/bible_legacy` by hand.

| Verse | Was | Now | Why |
|---|---|---|---|
| 1 Chronicles 28:16 | வெள்ளி மேைஐகளுக்கு | வெள்ளி மேஜைகளுக்கு | ஜ lost; same verse has மேஜைக்கும் |
| 1 John 1:2 | நித்தߠίமாயிருக்கிற | நித்தியமாயிருக்கிற | ί = ய (+0x800); lost sign before it is ி |
| 1 Kings 22:15 | அவன்: \`போம், | அவன்: போம், | stray quote mark; this Bible marks speech with a colon, no quotes |
| 1 Samuel 26:8 | ஒப்புக்கொடுத்தார்;\` இப்போதும் | ஒப்புக்கொடுத்தார்; இப்போதும் | stray mark after the semicolon |
| 1 Thessalonians 1:6 | தοருவசனத்தை | திருவசனத்தை | ο = ி (+0x800) |
| 2 Corinthians 5:16 | ஒருவனையுΠύ | ஒருவனையும் | ύ = ்; Π lost (ம); christsongs.in repaired copy agrees |
| 2 Corinthians 5:16 | நாΙ்கள் | நாங்கள் | Ι = ங (+0x800); christsongs.in agrees |
| 2 Corinthians 10:15 | வேலைகύகுட்பட்டு | வேலைக்குட்பட்டு | ύ = ் |
| 2 Corinthians 10:15 | மேன்மைபாராட்டமாட்Οோம் | மேன்மைபாராட்டமாட்டோம் | Ο = ட (+0x800) |
| 2 Peter 1:17 | பிரியήாயிருக்கிறேன் | பிரியமாயிருக்கிறேன் | ή = ம (+0x800) |
| 2 Thessalonians 2:7 | அக்கிரமத்தοன் | அக்கிரமத்தின் | ο = ி (+0x800) |
| Colossians 2:16 | குற்றப்படுத்தாதிருபύபானாக | குற்றப்படுத்தாதிருப்பானாக | ύ = ் |
| Daniel 4:32 | எனύறு விளம்பினது | என்று விளம்பினது | ύ = ் |
| Daniel 4:32 | உன்னதமாவர் | உன்னதமானவர் | typo (ன lost); confirmed against the printed O.V.; spelled உன்னதமானவர் in 12 other verses |
| Exodus 5:19 | குறைக͠Εபύபடாது | குறைக்கப்படாது | Ε = க, ύ = ் (+0x800); ͠ lost (்) |
| Exodus 25:29 | கிண்ணங்களைையும் | கிண்ணங்களையும் | doubled ை |
| Ezekiel 35:12 | இரையைாகக் | இரையாகக் | stray ை before ா |
| Habakkuk 3:1 | 1 ஆபகூக்  | ஆபகூக்  | verse number left in the text |
| Hebrews 10:39 | விசுவாசிக்கிறவர்களாயிருக்ՠοறோம் | விசுவாசிக்கிறவர்களாயிருக்கிறோம் | ο = ி (+0x800); ՠ lost (க) |
| Jeremiah 40:14 | என்றார்கள்\` ஆனாலும் | என்றார்கள்; ஆனாலும் | damaged mark; "; ஆனாலும்" is this Bible's form (272 vs 5) |
| Jonah 1:3 | தர்ஷீீசுக்குப் போகக் | தர்ஷீசுக்குப் போகக் | doubled ீ; same verse has தர்ஷீசுக்கு twice |
| Leviticus 13:45 | \`தீட்டு, தீட்டு\` என்று | தீட்டு, தீட்டு என்று | stray quote marks; என்று already marks the cry |
| Luke 6:19 | எல்லாரைையும் | எல்லாரையும் | doubled ை |
| Mark 5:20 | செய்தவைகளையெல்லξம் | செய்தவைகளையெல்லாம் | ξ = ா (+0x800) |
| Mark 13:7 | கேள்விப்படும்போத\`கலங்காதேயுங்கள் | கேள்விப்படும்போது கலங்காதேயுங்கள் | ு and space lost; christsongs.in agrees |
| Nahum 2:5 | அεர்கள் | அவர்கள் | ε = வ (+0x800) |
| Numbers 7:79 | ஒரρ வெӠύளிՠύகலமும் | ஒரு வெள்ளிக்கலமும் | ρ = ு, ύ = ்; Ӡ, ՠ lost (ள, க); the same formula as the other tribes |
| Philippians 2:17 | ேலும், உங்கள் | மேலும், உங்கள் | first letter lost; ?ேலும் can only be மேலும் (opens 78 verses) |
| Proverbs 21:16 | கூட்டΤ்தில் | கூட்டத்தில் | Τ = த (+0x800); christsongs.in agrees |
| Proverbs 21:16 | தாபரிப்பாΩ். | தாபரிப்பான். | Ω = ன (+0x800); christsongs.in agrees |
| Psalms 119:82 | என்னைĠύ தேற்றுவீர் | என்னைத் தேற்றுவீர் | ύ = ்; Ġ lost (த, doubled before தே) |
| Romans 9:2 | என்Ѡρ பரிசுத்த | என்று பரிசுத்த | ρ = ு; Ѡ lost (ற) |
