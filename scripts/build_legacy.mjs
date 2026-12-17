// Convert every src/bible/*.json (Unicode Tamil) to src/bible_legacy/*.json
// (Bamini bytes that the Tharmini font renders), preserving the JSON schema.
//
//   node scripts/build_legacy.mjs
//
// Uses the app's own converter (src/lib/tamil-convert.ts), so the verse images
// and the Tamil converter screen can never disagree. Its Tharmini conventions
// (';' as 0x40, brackets as parentheses, the source's double-keyed ு + ூ read
// as ூ) are documented there.
//
// Refuses to build from damaged source text, and checks the result decodes back
// to the source (scripts/check_bible.mjs). Fix a reported verse in src/bible
// and run this again; never patch src/bible_legacy by hand, since the next
// build would undo it.

import fs from 'node:fs'
import path from 'node:path'
import { unicodeToBamini } from '../src/lib/tamil-convert.ts'
import { SRC, DST, checkSource, checkLegacy } from './check_bible.mjs'

function fail(title, problems) {
  console.error(`${title}: ${problems.length}`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}

const sourceProblems = checkSource()
if (sourceProblems.length) fail('Not building: the source Bible has damaged text', sourceProblems)

function convert(node) {
  if (Array.isArray(node)) return node.map(convert)
  if (node && typeof node === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(node))
      out[k] = k === 'text' && typeof v === 'string' ? unicodeToBamini(v) : convert(v)
    return out
  }
  return node
}

fs.mkdirSync(DST, { recursive: true })
let count = 0
for (const name of fs.readdirSync(SRC).filter((f) => f.endsWith('.json')).sort()) {
  const data = JSON.parse(fs.readFileSync(path.join(SRC, name), 'utf8'))
  // Skip non-book files (e.g. Books.json, a table-of-contents index with no verses).
  if (!data || !Array.isArray(data.chapters)) continue
  count++
  fs.writeFileSync(path.join(DST, name), JSON.stringify(convert(data), null, 2))
}
console.log(`converted ${count} books -> src/bible_legacy`)

const legacyProblems = checkLegacy()
if (legacyProblems.length) fail('The converted Bible does not decode back to the source', legacyProblems)
console.log('checked: every verse decodes back to its source text')
