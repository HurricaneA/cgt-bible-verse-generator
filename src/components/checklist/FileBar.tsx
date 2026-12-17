import { useEffect, useId, type ReactNode } from 'react'
import {
  IconAlertTriangle,
  IconArrowUpRight,
  IconBrowserCheck,
  IconCircleCheck,
  IconCopy,
  IconDeviceFloppy,
  IconFilePlus,
  IconFileText,
  IconFolderOpen,
  IconPlayerPause,
  IconUnlink,
} from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Menu, type MenuEntry } from '../../ui/Menu'
import { announce } from '../../ui/announce'
import { isMac } from '../../ui/platform'
import type { FileStatus } from '../../hooks/useFileLink'

interface Props {
  /** The linked Markdown file, if any. */
  name: string | null
  status: FileStatus
  /** The browser can write to files (so auto-save to a file is possible). */
  canWriteFiles: boolean
  opening: boolean
  saving: boolean
  onNew: () => void
  onOpen: () => void
  onSave: () => void
  onSaveAs: () => void
  onExport: () => void
  onResume: () => void
  onReload: () => void
  onUnlink: () => void
}

const mod = isMac ? '⌘' : 'Ctrl+'

interface StatusView {
  tone: 'quiet' | 'busy' | 'ok' | 'warn' | 'bad'
  icon: ReactNode
  text: string
  action?: { label: string; onClick: () => void }
}

/**
 * The checklist's file: its name, whether it's saved, and Open / Save /
 * Export. The one surface in the app that carries the brand colour, because
 * it's where the work leaves the page.
 */
export default function FileBar(p: Props) {
  const nameId = useId()
  const icon = (node: ReactNode) => <span className="filebar__status-icon">{node}</span>
  const view: StatusView = (() => {
    switch (p.status) {
      case 'browser':
        return {
          tone: 'quiet',
          icon: icon(<IconBrowserCheck size={16} aria-hidden="true" />),
          text: p.canWriteFiles ? 'Saved in this browser only' : 'Saved on this device as you type',
        }
      case 'saving':
        return { tone: 'busy', icon: <span className="filebar__pulse" aria-hidden="true" />, text: 'Saving…' }
      case 'saved':
        return { tone: 'ok', icon: icon(<IconCircleCheck size={16} aria-hidden="true" />), text: 'All changes saved to this file' }
      case 'paused':
        return {
          tone: 'warn',
          icon: icon(<IconPlayerPause size={16} aria-hidden="true" />),
          text: 'Auto-save is paused.',
          action: { label: 'Resume', onClick: p.onResume },
        }
      case 'conflict':
        return {
          tone: 'warn',
          icon: icon(<IconAlertTriangle size={16} aria-hidden="true" />),
          text: 'The file was changed somewhere else.',
          action: { label: 'Load that version', onClick: p.onReload },
        }
      case 'missing':
        return {
          tone: 'bad',
          icon: icon(<IconAlertTriangle size={16} aria-hidden="true" />),
          text: 'The file was moved or deleted.',
          action: { label: 'Save as…', onClick: p.onSaveAs },
        }
      case 'error':
        return {
          tone: 'bad',
          icon: icon(<IconAlertTriangle size={16} aria-hidden="true" />),
          text: 'Couldn’t save to the file.',
          action: { label: 'Try again', onClick: p.onSave },
        }
    }
  })()

  // The status line changes as you type, so it isn't a live region; only the
  // states that need a decision are read out.
  useEffect(() => {
    if (view.tone === 'warn' || view.tone === 'bad') announce(view.text)
  }, [p.status])

  const menu: MenuEntry[] = [
    { label: 'Save as a new file…', icon: <IconCopy size={16} />, onSelect: p.onSaveAs },
  ]
  if (p.name) {
    menu.push({ label: 'Stop saving to this file', icon: <IconUnlink size={16} />, onSelect: p.onUnlink })
  }

  return (
    <section className="filebar" aria-labelledby={nameId}>
      <div className="filebar__inner">
        <div className="filebar__doc">
          <span className="filebar__tile" aria-hidden="true">
            <IconFileText size={22} stroke={1.75} />
          </span>
          <div className="filebar__text">
            <h2 id={nameId} className="filebar__name" title={p.name ?? undefined}>
              {p.name ?? 'MD checklist'}
            </h2>
            <p className="filebar__status" data-tone={view.tone}>
              {view.icon}
              <span>{view.text}</span>
              {view.action && (
                <button type="button" className="filebar__link" onClick={view.action.onClick}>
                  {view.action.label}
                </button>
              )}
            </p>
          </div>
        </div>

        {/* Bringing a checklist in on one side, sending it out on the other. */}
        <div className="filebar__actions">
          <div className="filebar__group">
            <Button
              className="filebar__btn filebar__btn--quiet"
              leftSection={<IconFilePlus size={18} aria-hidden="true" />}
              title="Start next week’s checklist from your usual service shape"
              onClick={p.onNew}
            >
              New
            </Button>
            <Button
              className="filebar__btn filebar__btn--quiet"
              loading={p.opening}
              leftSection={<IconFolderOpen size={18} aria-hidden="true" />}
              title={`Open a checklist (${mod}O)`}
              onClick={p.onOpen}
            >
              Open
            </Button>
          </div>
          <div className="filebar__group">
            <Button
              className="filebar__btn filebar__btn--save"
              loading={p.saving}
              leftSection={<IconDeviceFloppy size={18} aria-hidden="true" />}
              title={`Save (${mod}S)`}
              onClick={p.onSave}
            >
              Save
            </Button>
            <Button
              className="filebar__btn filebar__btn--export"
              leftSection={<IconArrowUpRight size={18} aria-hidden="true" />}
              title="PDF, images or WhatsApp text for the band"
              onClick={p.onExport}
            >
              Export
            </Button>
          </div>
        </div>

        {p.canWriteFiles && (
          <div className="filebar__more">
            <Menu label="More file options" items={menu} triggerClassName="filebar__menu" />
          </div>
        )}
      </div>
    </section>
  )
}
