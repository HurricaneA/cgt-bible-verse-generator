import { useRef, type ReactNode } from 'react'
import { IconFolderOpen } from '@tabler/icons-react'
import { Button } from '../../ui/Button'
import { OPEN_ACCEPT } from '../../lib/checklist-file'

interface Props {
  onFile: (file: File) => void
  busy?: boolean
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'md' | 'sm'
  className?: string
  children: ReactNode
}

/** A button that opens the file picker for a saved checklist PDF or image. */
export default function OpenButton({ onFile, busy, children, ...button }: Props) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button
        {...button}
        loading={busy}
        leftSection={<IconFolderOpen size={16} aria-hidden="true" />}
        onClick={() => input.current?.click()}
      >
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        accept={OPEN_ACCEPT}
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Cleared so picking the same file again still fires a change.
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </>
  )
}
