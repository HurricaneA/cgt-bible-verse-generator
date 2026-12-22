import { useEffect, useId, type ReactNode } from 'react'
import {
  IconAlertTriangle,
  IconArrowUpRight,
  IconBrowserCheck,
  IconCircleCheck,
  IconCopy,
  IconDeviceFloppy,
  IconFilePlus,
  IconFolderOpen,
  IconKeyboard,
  IconPlayerPause,
  IconRefresh,
  IconUnlink,
} from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { Menu, type MenuEntry } from '../../ui/Menu'
import { announce } from '../../ui/announce'
import { isMac } from '../../ui/platform'
import type { DocBarFileProps } from '../../hooks/useDocFile'

/** The file half (name, status, Open, Save…) comes from useDocFile's docBarProps. */
export interface DocBarProps extends DocBarFileProps {
  /** The document's own title: for the checklist, the Sunday written out. */
  title: string
  /** Under the title when there is one: the occasion. */
  subtitle?: string
  /** Shown while there's no title. Default "Sunday not set". */
  titleFallback?: string
  /** The New button's tooltip. */
  newHint: string
  /** The Open button's tooltip; the bar adds the shortcut, "(⌘O)". */
  openHint: string
  /** The Export button's tooltip. */
  exportHint: string
  /** More entries for the ⋯ menu, before "Save as a new file…". */
  menuExtra?: MenuEntry[]
  onNew: () => void
  onExport: () => void
  /** The keyboard shortcuts, folded under the bar (only where there's a keyboard). */
  shortcuts?: { open: boolean; onToggle: () => void; panelId: string }
}

const mod = isMac ? '⌘' : 'Ctrl+'

interface StatusView {
  tone: 'quiet' | 'busy' | 'ok' | 'warn' | 'bad'
  icon: ReactNode
  text: string
  action?: { label: string; onClick: () => void }
}

/**
 * The top of a document's page (the MD checklist, the runsheet): which one it
 * is, where it's saved, and what can be done with the file. New, Open and Save stay in view (a hidden
 * New is a New nobody finds); the rarer file actions wait under ⋯, and Export
 * is the one solid button on the page.
 */
export default function DocBar(p: DocBarProps) {
  const titleId = useId()
  const icon = (node: ReactNode) => <span className="docbar__status-icon">{node}</span>
  const view: StatusView = (() => {
    switch (p.status) {
      case 'browser':
        return {
          tone: 'quiet',
          icon: icon(<IconBrowserCheck size={16} aria-hidden="true" />),
          text: p.canWriteFiles ? 'Saved in this browser only' : 'Saved on this device as you type',
        }
      case 'saving':
        return { tone: 'busy', icon: <span className="docbar__pulse" aria-hidden="true" />, text: 'Saving…' }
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

  // The page's own entries first; the file's need a browser that can write files.
  const menu: MenuEntry[] = [...(p.menuExtra ?? [])]
  if (p.canWriteFiles) {
    if (menu.length) menu.push('separator')
    menu.push({ label: 'Save as a new file…', icon: <IconCopy size={16} />, onSelect: p.onSaveAs })
    if (p.name) {
      menu.push(
        { label: 'Reload from the file', icon: <IconRefresh size={16} />, onSelect: p.onReload },
        'separator',
        { label: 'Stop saving to this file', icon: <IconUnlink size={16} />, onSelect: p.onUnlink },
      )
    }
  }

  return (
    <section className="docbar" aria-labelledby={titleId}>
      <div className="docbar__inner">
      <div className="docbar__doc">
        <h2 id={titleId} className="docbar__title">
          <span className="docbar__date">{p.title || (p.titleFallback ?? 'Sunday not set')}</span>
          {p.subtitle?.trim() && (
            <>
              <span className="visually-hidden"> · </span>
              <span className="docbar__occasion">{p.subtitle.trim()}</span>
            </>
          )}
        </h2>
        <p className="docbar__status" data-tone={view.tone}>
          {p.name && (
            <span className="docbar__file" title={p.name}>
              {p.name}
            </span>
          )}
          <span className="docbar__state">
            {view.icon}
            <span>{view.text}</span>
            {view.action && (
              <button type="button" className="docbar__link" onClick={view.action.onClick}>
                {view.action.label}
              </button>
            )}
          </span>
        </p>
      </div>

      <div className="docbar__actions">
        <Button
          size="sm"
          className="docbar__btn"
          leftSection={<IconFilePlus size={16} aria-hidden="true" />}
          title={p.newHint}
          onClick={p.onNew}
        >
          New
        </Button>
        <Button
          size="sm"
          className="docbar__btn"
          loading={p.opening}
          leftSection={<IconFolderOpen size={16} aria-hidden="true" />}
          title={`${p.openHint} (${mod}O)`}
          onClick={p.onOpen}
        >
          Open
        </Button>
        <Button
          size="sm"
          className="docbar__btn"
          loading={p.saving}
          leftSection={<IconDeviceFloppy size={16} aria-hidden="true" />}
          title={`Save (${mod}S)`}
          onClick={p.onSave}
        >
          Save
        </Button>
        {menu.length > 0 && (
          <div className="docbar__more">
            <Menu label="More file options" items={menu} />
          </div>
        )}
        <Button
          size="sm"
          variant="primary"
          className="docbar__btn docbar__export"
          leftSection={<IconArrowUpRight size={16} aria-hidden="true" />}
          title={p.exportHint}
          onClick={p.onExport}
        >
          Export
        </Button>
        {p.shortcuts && (
          <Button
            size="sm"
            variant="ghost"
            className="docbar__keys"
            aria-expanded={p.shortcuts.open}
            aria-controls={p.shortcuts.panelId}
            // The name holds the visible word, which a narrow bar may hide.
            aria-label="Keyboard shortcuts"
            leftSection={<IconKeyboard size={16} aria-hidden="true" />}
            title="Keyboard shortcuts"
            onClick={p.shortcuts.onToggle}
          >
            <span className="docbar__keys-label">Shortcuts</span>
          </Button>
        )}
      </div>
      </div>
    </section>
  )
}
