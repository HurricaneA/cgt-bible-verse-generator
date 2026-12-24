import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useGenerateImages } from './hooks/useGenerateImages'
import { useRenderSettings } from './hooks/useRenderSettings'
import { TabList, TabPanel } from './ui/Tabs'
import Step, { type StepState } from './components/Step'
import FormatChooser from './components/FormatChooser'
import PassagePicker from './components/PassagePicker'
import ExportStage from './components/ExportStage'
import Converter from './components/Converter'
import ThemeToggle from './components/ThemeToggle'
import ChecklistPage from './components/checklist/ChecklistPage'
import RunsheetPage from './components/runsheet/RunsheetPage'
import type { OutputMode, PassageSelection } from './types'
import BrandMark from './components/BrandMark'
import Home from './components/Home'
import { pageFromHash, pageUrl, type Page, type Tool } from './routes'

// Text only, as the song book's cover would set them.
const TABS: { value: Tool; label: string; shortLabel: string }[] = [
  { value: 'images', label: 'Verse images', shortLabel: 'Images' },
  { value: 'converter', label: 'Tamil converter', shortLabel: 'Converter' },
  { value: 'checklist', label: 'MD checklist', shortLabel: 'Checklist' },
  { value: 'runsheet', label: 'Runsheet', shortLabel: 'Runsheet' },
]

const TITLE = 'Lampstand · Church tools'

export default function App() {
  const { state, generate, rerender, reset: clearResult } = useGenerateImages()
  const { settings, update, reset: resetSettings } = useRenderSettings()

  const [tab, setTabState] = useState<Page>(pageFromHash)
  const tabsId = useId()

  // Switching tabs replaces the address; going home, or from home into a
  // tool (a plain link), adds a history entry, so Back returns home.
  const setTab = useCallback((next: Page) => {
    setTabState(next)
    window.history.replaceState(null, '', pageUrl(next))
  }, [])

  const goHome = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    if (tab !== 'home') window.history.pushState(null, '', pageUrl('home'))
    setTabState('home')
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    const onHash = () => setTabState(pageFromHash())
    window.addEventListener('hashchange', onHash)
    window.addEventListener('popstate', onHash)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('popstate', onHash)
    }
  }, [])

  // The tab names the page in the browser's tab and history.
  useEffect(() => {
    const t = TABS.find((x) => x.value === tab)
    document.title = t ? `${t.label} · Lampstand` : TITLE
  }, [tab])

  // Opening a tool from the home screen removes the link that had focus;
  // put it on the tool's tab, so the keyboard carries on from there.
  useEffect(() => {
    if (tab === 'home') return
    const lost = !document.activeElement || document.activeElement === document.body
    if (lost) document.getElementById(`${tabsId}-tab-${tab}`)?.focus({ preventScroll: true })
  }, [tab, tabsId])
  const [outputMode, setOutputMode] = useState<OutputMode>('slide')
  const [selection, setSelection] = useState<PassageSelection | null>(null)
  const [frame, setFrame] = useState<HTMLImageElement | null>(null)
  const [frameName, setFrameName] = useState<string | null>(null)

  const exportRef = useRef<HTMLDivElement>(null)

  const busy = state.status === 'fetching' || state.status === 'rendering'
  const hasPages = state.status === 'done' && state.pages.length > 0

  // Exactly one step is "active" — the one you're standing on. A format is
  // always selected, but ticking step 1 before the user has touched anything
  // would be a lie, so it only completes once a passage exists.
  const current = hasPages || state.status === 'error' ? 3 : selection ? 2 : 1
  const stepState = (n: number): StepState =>
    n < current ? 'done' : n === current ? 'active' : 'locked'

  const handleFramePick = useCallback((file: File | null) => {
    if (!file) {
      setFrame(null)
      setFrameName(null)
      return
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      setFrame(img)
      URL.revokeObjectURL(url)
    }
    img.src = url
    setFrameName(file.name)
  }, [])

  // Live re-render the current images when a setting/mode/frame changes. No
  // re-fetch: the verses are already in hand.
  useEffect(() => {
    if (state.status === 'done') rerender(settings, { outputMode, frame })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, outputMode, frame])

  // Bring the results into view once they exist. Honours reduced-motion.
  useEffect(() => {
    if (!hasPages) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    exportRef.current?.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [hasPages])

  return (
    <>
      {/* The cloth: the green cover of the song book (.on-cloth, ui.css). */}
      <header className="app-header on-cloth">
        <div className="app-header__inner">
          <a
            className="brand"
            href={pageUrl('home')}
            onClick={goHome}
            aria-current={tab === 'home' ? 'page' : undefined}
          >
            <BrandMark />
            <span className="brand__text">
              <span className="brand__name">Lampstand</span>{' '}
              <span className="brand__sub">Church tools</span>
            </span>
          </a>
          <TabList
            id={tabsId}
            label="Tools"
            value={tab === 'home' ? null : tab}
            onChange={setTab}
            tabs={TABS}
          />
          <ThemeToggle />
        </div>
      </header>

      <main className="main">
        {tab === 'home' ? (
          <Home />
        ) : tab === 'images' ? (
          <TabPanel id={tabsId} value="images">
            <Step
              number={1}
              title="Choose the output format"
              description="This decides what each image looks like, and how many you get."
              state={stepState(1)}
            >
              <FormatChooser value={outputMode} onChange={setOutputMode} />
            </Step>

            <Step
              number={2}
              title="Pick the passage"
              description="Choose a book, a chapter, and the verses you need. Only verses that exist are offered."
              state={stepState(2)}
            >
              <PassagePicker
                busy={busy}
                onSelectionChange={setSelection}
                onGenerate={(sel) => generate(sel, settings, { outputMode, frame })}
              />
            </Step>

            <div ref={exportRef} style={{ scrollMarginTop: '5rem' }}>
              <Step
                number={3}
                title="Preview and export"
                description="Adjust anything on the right; the preview updates after each change. Then download the PNGs."
                state={stepState(3)}
                last
              >
                <ExportStage
                  state={state}
                  mode={outputMode}
                  selection={selection}
                  settings={settings}
                  update={update}
                  resetSettings={resetSettings}
                  dismissError={clearResult}
                  frameName={frameName}
                  onFramePick={handleFramePick}
                />
              </Step>
            </div>
          </TabPanel>
        ) : tab === 'converter' ? (
          <TabPanel id={tabsId} value="converter">
            <Converter />
          </TabPanel>
        ) : tab === 'checklist' ? (
          <TabPanel id={tabsId} value="checklist">
            <ChecklistPage />
          </TabPanel>
        ) : (
          <TabPanel id={tabsId} value="runsheet">
            <RunsheetPage />
          </TabPanel>
        )}
      </main>
    </>
  )
}
