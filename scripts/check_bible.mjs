// Checks the bundled Tamil Bible end to end and exits non-zero on any problem,
// so a damaged verse can't reach a slide again. Runs before every build
// (package.json) and at the end of scripts/build_legacy.mjs.
//
//   node scripts/check_bible.mjs
//
// 1. The source (src/bible/*.json, Unicode) may hold only Tamil letters,
//    digits, spaces and the punctuation the Tharmini font draws as itself, and
//    every vowel sign and pulli must sit on a consonant. This catches damaged
//    UTF-8 that turned Tamil letters into Greek or Cyrillic ones (ஒருவனையுΠύ),
//    stray or doubled signs (மேைஐகள், தர்ஷீீசு), and ASCII that Bamini fonts
//    draw as Tamil letters (` is ஹ, " is ”). Square brackets are allowed: the
//    converter draws them as parentheses, since Tharmini has none.
// 2. The generated Bamini (src/bible_legacy/*.json) must hold the same verses,
//    use only bytes Tharmini has a glyph for, and decode back to exactly the
//    source text. That catches a stale or hand-patched build, and any converter
//    rule that doesn't round-trip (ரூ was once written as \& instead of &).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { baminiToUnicode } from '../src/lib/tamil-convert.ts'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SRC = path.join(ROOT, 'src', 'bible')
export const DST = path.join(ROOT, 'src', 'bible_legacy')

const CONSONANT = /[க-ஹ]/
const SIGN = /[ா-்ௗ]/ // vowel signs, pulli, au length mark
const TAMIL_LETTER = /[ஃஅ-ஔக-ஹ]/
const PUNCTUATION = new Set([' ', '.', ',', ';', ':', '?', '!', '(', ')', '[', ']', '-'])
const DIGIT = /[0-9]/

/** The build's one source fix-up: the double-keyed long uu (ு + ூ) is ூ. */
export const normalizeSource = (text) => text.split('ு' + 'ூ').join('ூ')

// The source as the slides draw it. Bamini draws ௌ as ெ + ள (and ஔ as ஒ + ள),
// so the source's two spellings of the au sound (மௌனம், மெளனம்) are the same
// keystrokes and glyphs; and brackets are drawn as parentheses (see
// unicodeToBamini).
const asDrawn = (text) =>
  normalizeSource(text)
    .split('ௌ').join('ெள')
    .split('ஔ').join('ஒள')
    .split('[').join('(')
    .split(']').join(')')

const hex = (c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')

/** What's wrong with one verse of source text, in words; empty if nothing. */
export function sourceProblems(raw, verse) {
  const problems = []
  if (!raw.trim()) return ['empty verse']
  if (verse && new RegExp(`^\\s*${verse}\\s`).test(raw)) problems.push('starts with its own verse number')
  const text = normalizeSource(raw)
  const chars = [...text]
  chars.forEach((c, i) => {
    const at = `"${chars.slice(Math.max(0, i - 6), i + 4).join('')}"`
    if (SIGN.test(c)) {
      if (!CONSONANT.test(chars[i - 1] ?? '')) problems.push(`${hex(c)} ${c} not on a consonant at ${at}`)
    } else if (!TAMIL_LETTER.test(c) && !PUNCTUATION.has(c) && !DIGIT.test(c)) {
      problems.push(`unexpected ${JSON.stringify(c)} ${hex(c)} at ${at}`)
    }
  })
  if (/ {2,}|^ | $/.test(text)) problems.push('stray spaces')
  return problems
}

/** Every verse of every book in a folder of book JSON files. */
export function* verses(dir) {
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
    if (!Array.isArray(data?.chapters)) continue // Books.json is an index
    for (const c of data.chapters)
      for (const v of c.verses)
        yield { book: name.replace(/\.json$/, ''), chapter: c.chapter, verse: v.verse, text: v.text }
  }
}

/** The character codes the Tharmini font has glyphs for. */
export function tharminiCmap() {
  const buf = fs.readFileSync(path.join(ROOT, 'src', 'font', 'Tharmini.ttf'))
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const numTables = dv.getUint16(4)
  let cmapOff = 0
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16
    const tag = String.fromCharCode(...[0, 1, 2, 3].map((k) => buf[rec + k]))
    if (tag === 'cmap') cmapOff = dv.getUint32(rec + 8)
  }
  const codes = new Set()
  const nSub = dv.getUint16(cmapOff + 2)
  for (let i = 0; i < nSub; i++) {
    const subOff = cmapOff + dv.getUint32(cmapOff + 4 + i * 8 + 4)
    const fmt = dv.getUint16(subOff)
    if (fmt === 0) {
      for (let c = 0; c < 256; c++) if (buf[subOff + 6 + c] !== 0) codes.add(c)
    } else if (fmt === 6) {
      const first = dv.getUint16(subOff + 6)
      const count = dv.getUint16(subOff + 8)
      for (let k = 0; k < count; k++) if (dv.getUint16(subOff + 10 + k * 2) !== 0) codes.add(first + k)
    } else if (fmt === 4) {
      const segX2 = dv.getUint16(subOff + 6)
      const segCount = segX2 / 2
      const endO = subOff + 14
      const startO = endO + segX2 + 2
      const deltaO = startO + segX2
      const rangeO = deltaO + segX2
      for (let s = 0; s < segCount; s++) {
        const end = dv.getUint16(endO + s * 2)
        const start = dv.getUint16(startO + s * 2)
        const delta = dv.getUint16(deltaO + s * 2)
        const rangeOffset = dv.getUint16(rangeO + s * 2)
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g
          if (rangeOffset === 0) g = (c + delta) & 0xffff
          else {
            const gi = dv.getUint16(rangeO + s * 2 + rangeOffset + (c - start) * 2)
            g = gi === 0 ? 0 : (gi + delta) & 0xffff
          }
          if (g !== 0) codes.add(c)
        }
      }
    }
  }
  return codes
}

/** Problems in the source text alone, as "Book c:v  problem" lines. */
export function checkSource() {
  const out = []
  for (const v of verses(SRC))
    for (const p of sourceProblems(v.text, v.verse)) out.push(`${v.book} ${v.chapter}:${v.verse}  ${p}`)
  return out
}

/** Problems in the generated Bamini, measured against the source. */
export function checkLegacy() {
  const out = []
  const cmap = tharminiCmap()
  const source = new Map()
  for (const v of verses(SRC)) source.set(`${v.book} ${v.chapter}:${v.verse}`, v.text)
  const seen = new Set()
  for (const v of verses(DST)) {
    const ref = `${v.book} ${v.chapter}:${v.verse}`
    seen.add(ref)
    if (!source.has(ref)) {
      out.push(`${ref}  in src/bible_legacy but not in src/bible`)
      continue
    }
    const missing = [...new Set([...v.text].filter((c) => !cmap.has(c.codePointAt(0))))]
    if (missing.length) out.push(`${ref}  no Tharmini glyph for ${missing.map((c) => `${JSON.stringify(c)} ${hex(c)}`).join(', ')}`)
    const want = asDrawn(source.get(ref))
    const got = asDrawn(baminiToUnicode(v.text))
    if (got !== want) {
      let i = 0
      while (i < want.length && want[i] === got[i]) i++
      out.push(`${ref}  decodes differently from the source at "${want.slice(Math.max(0, i - 8), i + 8)}" (decoded "${got.slice(Math.max(0, i - 8), i + 8)}")`)
    }
  }
  for (const ref of source.keys()) if (!seen.has(ref)) out.push(`${ref}  missing from src/bible_legacy`)
  return out
}

function report(title, problems) {
  if (!problems.length) return true
  console.error(`\n${title}: ${problems.length}`)
  for (const p of problems.slice(0, 200)) console.error('  ' + p)
  if (problems.length > 200) console.error(`  …and ${problems.length - 200} more`)
  return false
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const ok = [
    report('Problems in the source Bible (src/bible)', checkSource()),
    report('Problems in the generated Bamini Bible (src/bible_legacy)', checkLegacy()),
  ].every(Boolean)
  if (!ok) {
    console.error('\nFix the source text, then run: node scripts/build_legacy.mjs')
    process.exit(1)
  }
  console.log('Bible text OK: every verse is clean Tamil and its Bamini decodes back to it.')
}
