import { PARTS, ENDINGS, isBlankPart, longDate, songNumbers, type Checklist, type Part } from './checklist'
import { sectionSummaries } from './chordsheet'

/*
 * The checklist as a WhatsApp message. WhatsApp's own markup only: *bold*,
 * _italic_, and plain bullets. It has no headings, so set titles are bold
 * capitals to stand apart from bold song names.
 */

/** WhatsApp only bolds when the asterisks hug the text. */
const bold = (s: string) => (s.trim() ? `*${s.trim()}*` : '')
const italic = (s: string) => (s.trim() ? `_${s.trim()}_` : '')

/** Continuation lines of a multi-line note line up under the first. */
const indent = (s: string) => s.trim().replace(/\r/g, '').split('\n').join('\n   ')

function partLine(p: Part): string {
  const text = indent(p.text)
  if (p.type === 'note' && p.remember) return `• ${bold('Remember:')} ${text}`.trimEnd()
  const label = PARTS[p.type].longLabel ?? PARTS[p.type].label
  if (p.type === 'ending' && p.ending) {
    const style = ENDINGS.find((e) => e.value === p.ending)?.label ?? ''
    return `• Ending: ${style}${text ? ` — ${text}` : ''}`
  }
  return text ? `• ${label}: ${text}` : `• ${label}`
}

export function checklistToText(c: Checklist): string {
  const out: string[] = []
  if (c.church.trim()) out.push(c.church.trim())
  out.push(bold(`MD checklist · ${longDate(c.date)}`))
  if (c.title.trim()) out.push(italic(c.title))

  for (const set of c.sets) {
    out.push('', bold((set.title.trim() || 'Untitled set').toUpperCase()))
    const numbers = songNumbers(set)
    for (const item of set.items) {
      if (item.kind === 'cue') {
        const label = bold(item.label.trim() || 'Cue')
        out.push(item.text.trim() ? `${label}: ${indent(item.text)}` : label)
        continue
      }
      const n = numbers.get(item.id)
      const name = item.name.trim() || 'Untitled song'
      const key = item.key ? ` — Key ${item.key}` : ''
      out.push(`${bold(`${n ? `${n}. ` : ''}${name}`)}${key}`)
      for (const s of sectionSummaries(item)) {
        const chords = s.chords.length ? `[${s.chords.join(' ')}]` : ''
        const text = [chords, indent(s.text)].filter(Boolean).join(' ')
        out.push(`• ${s.label}: ${text}`)
      }
      item.parts.filter((p) => !isBlankPart(p)).forEach((p) => out.push(partLine(p)))
      out.push('')
    }
    while (out[out.length - 1] === '') out.pop()
  }
  return out.join('\n').trim() + '\n'
}
