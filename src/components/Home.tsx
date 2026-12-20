import type { ReactNode } from 'react'
import { IconArrowRight, IconArrowsUpDown } from '@tabler/icons-react'
import { HASH, type Tool } from '../routes'

/*
 * The home screen: what each tool does, shown as what it makes. Each preview
 * is a small, faithful copy of the real output (the slide's proportions come
 * from lib/config.ts, the file names from lib/filename.ts, the sheet's look
 * from lib/checklist-render.ts), not an illustration of it.
 *
 * The verse is Psalm 119:105, the one the mark is drawn from, in the bundled
 * Bible's own Bamini and its Unicode.
 */

const VERSE_TA =
  'உம்முடைய வசனம் என் கால்களுக்குத் தீபமும், என் பாதைக்கு வெளிச்சமுமாயிருக்கிறது.'
const HALF_BAMINI = 'ck;Kila trdk; vd; fhy;fSf;Fj; jPgKk;'
const HALF_UNICODE = 'உம்முடைய வசனம் என் கால்களுக்குத் தீபமும்'

/** A 1920×1080 slide at thumbnail size, laid out in the canvas's own units. */
function SlideShot() {
  return (
    <div className="shot-slides">
      <div className="shot-slide">
        <span className="shot-slide__rule" />
        <span className="shot-slide__title">
          <span lang="ta">சங்கீதம் 119:105</span>
          <span>Psalms 119:105</span>
        </span>
        <span className="shot-slide__verse" lang="ta">
          105. {VERSE_TA}
        </span>
      </div>
      <ol className="shot-files">
        <li>01_Psalms_119_105.png</li>
        <li>02_Psalms_119_106.png</li>
      </ol>
    </div>
  )
}

function ConvertShot() {
  return (
    <div className="shot-convert">
      <span className="shot-convert__label">Bamini, as it looks without its font</span>
      <span className="shot-convert__bamini">{HALF_BAMINI}</span>
      <span className="shot-convert__swap">
        <IconArrowsUpDown size={16} />
      </span>
      <span className="shot-convert__label">Unicode, readable anywhere</span>
      <span className="shot-convert__tamil" lang="ta">
        {HALF_UNICODE}
      </span>
    </div>
  )
}

/**
 * The band's sheet: paper, so it ignores the theme, as the export does. Set
 * like a page of the song book: the song's number and its parts in the
 * margin, Remember in a ruled box.
 */
function SheetShot() {
  return (
    <div className="shot-sheet">
      <span className="shot-sheet__title">MD checklist</span>
      {/* Who, which Sunday, what Sunday: each kept whole, as the export sets them. */}
      <span className="shot-sheet__date">
        <span>Tamil Fellowship Worship Team</span> · <span>Sunday, 20 December</span> ·{' '}
        <b>Christmas Sunday</b>
      </span>
      <div className="shot-sheet__body">
        <span className="shot-sheet__set">
          Worship <small>1 song</small>
        </span>
        <span className="shot-sheet__num">1</span>
        <span className="shot-sheet__song">
          Amazing Grace
          <span className="shot-sheet__key">Key G</span>
        </span>
        <span className="shot-sheet__label">Intro</span>
        <span className="shot-sheet__note">Keys only, 4 bars</span>
        <span className="shot-sheet__label">Ending</span>
        <span className="shot-sheet__note">
          <span className="shot-sheet__chip">Hold</span> last chord, then pray
        </span>
        <span className="shot-sheet__label">Remember</span>
        <span className="shot-sheet__note shot-sheet__note--remember">Capo 2 on acoustic</span>
      </div>
    </div>
  )
}

const TOOLS: {
  tool: Tool
  name: string
  does: string
  open: string
  shot: ReactNode
}[] = [
  {
    tool: 'images',
    name: 'Verse images',
    does: 'Pick a passage and download it as 1920×1080 PNGs: full slides for the projector, or transparent lower thirds for the livestream. Named in order, ready for ProPresenter, OBS or vMix.',
    open: 'Make verse images',
    shot: <SlideShot />,
  },
  {
    tool: 'converter',
    name: 'Tamil converter',
    does: 'Turn lyrics typed in the old Bamini font into Unicode Tamil that shows up anywhere, or back into Bamini for software that still needs it.',
    open: 'Convert Tamil text',
    shot: <ConvertShot />,
  },
  {
    tool: 'checklist',
    name: 'MD checklist',
    does: "Plan Sunday song by song: the keys, how each song starts and ends, and the cues the band mustn't miss. Add a song's chord sheet and your notes sit beside its lines. Send it to the band as a PDF, an image or WhatsApp text.",
    open: 'Write a checklist',
    shot: <SheetShot />,
  },
]

export default function Home() {
  return (
    <section className="home" aria-labelledby="home-title">
      <header className="home__intro">
        <h1 id="home-title" className="home__title">
          Ready for Sunday
        </h1>
        <p className="home__lede">
          Three tools for a Tamil worship team: scripture for the screens, lyrics in the encoding
          your software expects, and the band's checklist.
        </p>
      </header>

      <ul className="home__tools">
        {TOOLS.map((t) => (
          <li key={t.tool} className="tool">
            <div className="tool__text">
              <h2 className="tool__name">{t.name}</h2>
              <p className="tool__does">{t.does}</p>
              {/* A standard button, stretched over the whole row, preview
                  included. */}
              <a className="btn btn--secondary tool__open" href={HASH[t.tool]}>
                {t.open}
                <IconArrowRight size={16} aria-hidden="true" />
              </a>
            </div>
            <div className="tool__shot" aria-hidden="true">
              {t.shot}
            </div>
          </li>
        ))}
      </ul>

      {/* The AGPL asks that people using the site can get its source. */}
      <p className="home__foot">
        Free software under the AGPL.{' '}
        <a href="https://github.com/HurricaneA/cgt-bible-verse-generator" rel="noopener">
          Source code
        </a>{' '}
        · <a href="THIRD-PARTY.txt">Third-party notices</a>
      </p>
    </section>
  )
}
