import { useId, useRef, useState } from 'react'
import {
  IconEye,
  IconLayoutList,
  IconListDetails,
  IconPlus,
  IconRefresh,
} from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Segmented } from '../../ui/controls'
import { useToast } from '../../ui/Toast'
import { useChecklist } from '../../hooks/useChecklist'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import SkeletonSetup from './SkeletonSetup'
import SetBlock from './SetBlock'
import ExportPanel from './ExportPanel'
import OpenButton from './OpenButton'
import { buildSkeleton, longDate, newSet } from '../../lib/checklist'
import { ChecklistFileError, openChecklistFile, type OpenFailure } from '../../lib/checklist-file'

// What went wrong, in terms of what to do next.
const OPEN_ERRORS: Record<OpenFailure, string> = {
  unsupported: 'That file can’t be opened here. Choose a PDF or image saved from the MD checklist.',
  'no-data':
    'There’s no checklist inside that file. Only PDFs and images saved from here can be reopened.',
  photo: 'That image was compressed, so the checklist inside it is gone. Open the PDF instead.',
  newer: 'That checklist was saved by a newer version of this page. Reload and try again.',
  damaged: 'That file looks damaged and can’t be opened. Try saving it again.',
}

type View = 'edit' | 'preview'

export default function ChecklistPage() {
  const { checklist, dispatch, template, saveTemplate, setChurch } = useChecklist()
  const [setupOpen, setSetupOpen] = useState(false)
  const [view, setView] = useState<View>('edit')
  const [opening, setOpening] = useState(false)
  const wide = useMediaQuery('(min-width: 64rem)')
  const toast = useToast()
  const topRef = useRef<HTMLDivElement>(null)
  const ids = { date: useId(), title: useId(), church: useId() }

  async function openFile(file: File) {
    setOpening(true)
    try {
      const opened = await openChecklistFile(file)
      const previous = checklist
      dispatch({ type: 'replace', checklist: opened })
      setSetupOpen(false)
      setView('edit')
      window.scrollTo({ top: 0 })
      toast(
        'success',
        `Opened the checklist for ${longDate(opened.date)}.`,
        previous
          ? {
              action: {
                label: 'Undo',
                onClick: () => dispatch({ type: 'replace', checklist: previous }),
              },
            }
          : undefined,
      )
    } catch (e) {
      toast('error', OPEN_ERRORS[e instanceof ChecklistFileError ? e.reason : 'damaged'])
    } finally {
      setOpening(false)
    }
  }

  if (!checklist || setupOpen) {
    return (
      <SkeletonSetup
        template={template}
        canCancel={!!checklist}
        onOpen={openFile}
        opening={opening}
        onCancel={() => {
          setSetupOpen(false)
          window.scrollTo({ top: 0 })
        }}
        onCreate={(tpl, meta) => {
          const previous = checklist
          saveTemplate(tpl)
          dispatch({ type: 'replace', checklist: buildSkeleton(tpl, meta) })
          setSetupOpen(false)
          setView('edit')
          // The Create button sits at the foot of a long form; start the new
          // checklist from its top.
          window.scrollTo({ top: 0 })
          if (previous) {
            toast('info', 'Started a new checklist.', {
              action: {
                label: 'Undo',
                onClick: () => dispatch({ type: 'replace', checklist: previous }),
              },
            })
          }
        }}
      />
    )
  }

  const songs = checklist.sets.flatMap((s) => s.items).filter((i) => i.kind === 'song')
  const anyOpen = songs.some((s) => s.kind === 'song' && !s.collapsed)

  function show(next: View) {
    setView(next)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    topRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <div className="md" ref={topRef}>
      {!wide && (
        <div className="md__switch">
          <Segmented<View>
            label="Show"
            value={view}
            onChange={setView}
            options={[
              { value: 'edit', label: 'Edit' },
              { value: 'preview', label: 'Preview & export' },
            ]}
          />
        </div>
      )}

      <div className="md__layout" data-view={wide ? 'both' : view}>
        <div className="md__editor">
          <div className="mdmeta">
            <div className="mdmeta__intro">
              <h2 className="mdmeta__heading">MD checklist</h2>
              <p className="mdmeta__lede">
                Add only what the band needs to know. Everything saves on this device as you type.
              </p>
            </div>
            <div className="mdmeta__fields">
              <div className="field">
                <label className="field__label" htmlFor={ids.date}>
                  Sunday
                </label>
                <input
                  id={ids.date}
                  className="input"
                  type="date"
                  value={checklist.date}
                  onChange={(e) => dispatch({ type: 'meta', patch: { date: e.target.value } })}
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor={ids.title}>
                  Occasion <span className="field__optional">optional</span>
                </label>
                <input
                  id={ids.title}
                  className="input"
                  value={checklist.title}
                  placeholder="e.g. Christmas Sunday"
                  onChange={(e) => dispatch({ type: 'meta', patch: { title: e.target.value } })}
                />
              </div>
              <div className="field mdmeta__wide">
                <label className="field__label" htmlFor={ids.church}>
                  Church or team name <span className="field__optional">optional</span>
                </label>
                <input
                  id={ids.church}
                  className="input"
                  value={checklist.church}
                  placeholder="Printed at the top of the sheet"
                  onChange={(e) => setChurch(e.target.value)}
                />
              </div>
            </div>
            <div className="mdmeta__toolbar">
              {songs.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  leftSection={
                    anyOpen ? (
                      <IconLayoutList size={16} aria-hidden="true" />
                    ) : (
                      <IconListDetails size={16} aria-hidden="true" />
                    )
                  }
                  onClick={() => dispatch({ type: 'collapseAll', collapsed: anyOpen })}
                >
                  {anyOpen ? 'Collapse all songs' : 'Expand all songs'}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                leftSection={<IconRefresh size={16} aria-hidden="true" />}
                onClick={() => {
                  setSetupOpen(true)
                  window.scrollTo({ top: 0 })
                }}
              >
                New checklist
              </Button>
              <OpenButton size="sm" variant="ghost" busy={opening} onFile={openFile}>
                Open a checklist
              </OpenButton>
            </div>
          </div>

          {checklist.sets.map((set, i) => (
            <SetBlock
              key={set.id}
              checklist={checklist}
              set={set}
              index={i}
              songParts={template.songParts}
              dispatch={dispatch}
            />
          ))}

          <div className="md__foot">
            <Button
              variant="secondary"
              leftSection={<IconPlus size={16} aria-hidden="true" />}
              onClick={() => dispatch({ type: 'addSet', set: newSet('') })}
            >
              Add a set
            </Button>
            {!wide && (
              <Button
                variant="primary"
                leftSection={<IconEye size={16} aria-hidden="true" />}
                onClick={() => show('preview')}
              >
                Preview & export
              </Button>
            )}
          </div>
        </div>

        <aside className="md__preview" aria-label="Preview and export">
          <ExportPanel checklist={checklist} visible={wide || view === 'preview'} />
        </aside>
      </div>
    </div>
  )
}
