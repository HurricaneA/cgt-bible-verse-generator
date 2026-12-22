import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconCircleCheck, IconAlertCircle, IconInfoCircle, IconX } from '@tabler/icons-react'
import { IconButton } from './Button'

type Tone = 'success' | 'error' | 'info'

interface ToastAction {
  label: string
  onClick: () => void
}

interface Toast {
  id: number
  tone: Tone
  message: string
  action?: ToastAction
}

/** Shows a toast; returns its id, for taking it down early. */
type Show = (tone: Tone, message: string, options?: { action?: ToastAction }) => number

const ToastContext = createContext<{ show: Show; dismiss: (id: number) => void } | null>(null)

const DURATION_MS = 4000
// A toast that offers Undo stays longer: reading it, finding the button and
// deciding takes more than a glance.
const ACTION_DURATION_MS = 7000

const ICON: Record<Tone, ReactNode> = {
  success: <IconCircleCheck size={18} />,
  error: <IconAlertCircle size={18} />,
  info: <IconInfoCircle size={18} />,
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const show = useCallback<Show>(
    (tone, message, options) => {
      const id = nextId.current++
      const action = options?.action
      setToasts((t) => [...t, { id, tone, message, action }])
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), action ? ACTION_DURATION_MS : DURATION_MS),
      )
      return id
    },
    [dismiss],
  )
  const value = useMemo(() => ({ show, dismiss }), [show, dismiss])

  // Clear pending timers if the provider unmounts mid-flight.
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Polite live region: announced without interrupting the current task. */}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.tone}`}>
            <span className="toast__icon" aria-hidden="true">
              {ICON[t.tone]}
            </span>
            <span className="toast__body">{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="toast__action"
                onClick={() => {
                  t.action!.onClick()
                  dismiss(t.id)
                }}
              >
                {t.action.label}
              </button>
            )}
            <IconButton label="Dismiss notification" onClick={() => dismiss(t.id)}>
              <IconX size={16} />
            </IconButton>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const toasts = useContext(ToastContext)
  if (!toasts) throw new Error('useToast must be used inside <ToastProvider>')
  return toasts.show
}

/** Takes a toast down before its time, when what it says or offers no longer holds. */
export function useDismissToast() {
  const toasts = useContext(ToastContext)
  if (!toasts) throw new Error('useDismissToast must be used inside <ToastProvider>')
  return toasts.dismiss
}
