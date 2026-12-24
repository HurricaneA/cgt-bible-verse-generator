import { IconX } from '@tabler/icons-react'
import { Button, IconButton } from '../../ui/Button'
import { ColorField, type Swatch } from '../../ui/controls'
import { useColorScheme } from '../../theme/ColorScheme'
import { USUAL_COLORS, isUsual, songIsPaler } from '../../lib/runsheet-colors'
import { useSheetColors } from './SheetColors'

// The usual colour first. Any of a row's goes with any of the others'.
const BANDS: Swatch[] = [
  { value: USUAL_COLORS.band, name: 'Green, the usual' },
  { value: '#1f3a5f', name: 'Navy' },
  { value: '#6b1f33', name: 'Burgundy' },
  { value: '#4a2c5e', name: 'Plum' },
  { value: '#333333', name: 'Charcoal' },
  { value: '#e2e2e2', name: 'Light grey' },
]
const SONGS: Swatch[] = [
  { value: USUAL_COLORS.song, name: 'Pale green, the usual' },
  { value: '#fff3b8', name: 'Soft yellow' },
  { value: '#dbe7f3', name: 'Pale blue' },
  { value: '#f6dfe3', name: 'Pale rose' },
  { value: '#ececec', name: 'Light grey' },
  { value: '#ffffff', name: 'No colour', none: true },
]
const LINES: Swatch[] = [
  { value: USUAL_COLORS.line, name: 'Grey, the usual' },
  { value: '#d6d6d6', name: 'Light grey' },
  { value: '#767676', name: 'Dark grey' },
  { value: '#111111', name: 'Black' },
  { value: '#7fa594', name: 'Green' },
  { value: '#8aa4c4', name: 'Blue' },
]

/**
 * The colours of the sheet's sections, songs and lines. A change shows at
 * once, on the sheet and in the sample here: on a phone the tray pushes the
 * sheet off the screen. It isn't an edit of the runsheet, so there's nothing
 * to save and nothing for ⌘Z; "Back to the usual colours" has an Undo.
 */
export default function ColorTray({ id, onClose }: { id: string; onClose: () => void }) {
  const { colors, change, reset } = useSheetColors()
  const { resolved } = useColorScheme()
  const usual = isUsual(colors)

  return (
    <div
      className="tray rs__colortray"
      id={id}
      role="group"
      aria-labelledby={`${id}-title`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="tray__head">
        <span className="tray__title" id={`${id}-title`}>
          Colours
        </span>
        <IconButton label="Close colours" onClick={onClose}>
          <IconX size={16} aria-hidden="true" />
        </IconButton>
      </div>

      <div className="rs__sample" aria-hidden="true">
        <span className="rs__sample-band">Worship</span>
        <span className="rs__sample-row" data-song>
          <b>6:00am</b>
          <span>
            <b>Amazing Grace</b>
            <b>G</b>
          </span>
          <span>Handheld 1</span>
        </span>
        <span className="rs__sample-row">
          <b>6:05am</b>
          <span>
            <b>Welcome</b>
          </span>
          <span>Handheld 2</span>
        </span>
      </div>

      <ColorField label="Sections" value={colors.band} onChange={(c) => change('band', c)} swatches={BANDS} />
      <div>
        <ColorField label="Songs" value={colors.song} onChange={(c) => change('song', c)} swatches={SONGS} />
        <p className="rs__colornote" role="status">
          {songIsPaler(colors) && 'Songs use a paler shade of this, so their words stay easy to read.'}
        </p>
      </div>
      <ColorField label="Lines" value={colors.line} onChange={(c) => change('line', c)} swatches={LINES} />

      <p className="mdsetup__hint rs__colorscope">
        Every runsheet on this device uses these colours, on screen and in the PDF and image. A runsheet opened on
        another device shows that device’s colours.
        {resolved === 'dark' && ' In the dark theme the screen uses darker shades; the PDF and image don’t.'}
      </p>
      <div>
        {/* aria-disabled, not disabled: pressing it leaves the keyboard's focus here. */}
        <Button
          variant="ghost"
          size="sm"
          className="addbtn rs__colorreset"
          aria-disabled={usual}
          onClick={() => !usual && reset()}
        >
          Back to the usual colours
        </Button>
      </div>
    </div>
  )
}
