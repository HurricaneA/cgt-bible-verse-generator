import type { ReactNode } from 'react'
import {
  IconAlertCircleFilled,
  IconArrowRight,
  IconArrowsUpDown,
  IconLanguage,
  IconListCheck,
  IconPhoto,
} from '@tabler/icons-react'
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

/** The band's sheet: paper, so it ignores the theme, as the export does. */
function SheetShot() {
  return (
    <div className="shot-sheet">
      <span className="shot-sheet__title">MD checklist</span>
      <span className="shot-sheet__date">
        Sunday, 20 December · <b>Christmas Sunday</b>
      </span>
      <span className="shot-sheet__set">
        Worship <small>1 song</small>
      </span>
      <span className="shot-sheet__song">
        <span className="shot-sheet__num">1</span>
        Amazing Grace
        <span className="shot-sheet__key">Key G</span>
      </span>
      <span className="shot-sheet__part">
        <span>Intro</span>
        <span>Keys only, 4 bars</span>
      </span>
      <span className="shot-sheet__part">
        <span>Ending</span>
        <span>
          <span className="shot-sheet__chip">Hold</span> last chord, then pray
        </span>
      </span>
      <span className="shot-sheet__part shot-sheet__part--remember">
        <span>
          <IconAlertCircleFilled size={14} />
          Remember
        </span>
        <span>Capo 2 on acoustic</span>
      </span>
    </div>
  )
}

const TOOLS: {
  tool: Tool
  name: string
  icon: ReactNode
  does: string
  open: string
  shot: ReactNode
}[] = [
  {
    tool: 'images',
    name: 'Verse images',
    icon: <IconPhoto size={20} />,
    does: 'Pick a passage and download it as 1920×1080 PNGs: full slides for the projector, or transparent lower thirds for the livestream. Named in order, ready for ProPresenter, OBS or vMix.',
    open: 'Make verse images',
    shot: <SlideShot />,
  },
  {
    tool: 'converter',
    name: 'Tamil converter',
    icon: <IconLanguage size={20} />,
    does: 'Turn lyrics typed in the old Bamini font into Unicode Tamil that shows up anywhere, or back into Bamini for software that still needs it.',
    open: 'Convert Tamil text',
    shot: <ConvertShot />,
  },
  {
    tool: 'checklist',
    name: 'MD checklist',
    icon: <IconListCheck size={20} />,
    does: "Plan Sunday song by song: the keys, how each song starts and ends, and the cues the band mustn't miss. Send it to the band as a PDF, an image or WhatsApp text.",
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
              <h2 className="tool__name">
                {t.icon}
                {t.name}
              </h2>
              <p className="tool__does">{t.does}</p>
              {/* Stretched over the whole row, preview included. */}
              <a className="tool__open" href={HASH[t.tool]}>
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
    </section>
  )
}
