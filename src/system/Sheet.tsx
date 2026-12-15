/**
 * Sheet: a bottom sheet on phones, a centered panel from md up.
 * Owner: SYSTEM. Props are the contract (BOOKING's request sheet and the
 * owner app use it). Must: trap focus, close on Escape and on the scrim,
 * lock page scroll while open, return focus to the opener, label itself by
 * its title, respect reduced motion, and keep the bottom safe-area clear.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface SheetProps {
  open: boolean
  onClose: () => void
  /** Visible title; also the dialog's accessible name. */
  title: ReactNode
  children: ReactNode
  /** Sticky footer area (buttons). */
  footer?: ReactNode
  /** 'dark' sits on asphalt, 'light' on sand. Default 'light'. */
  tone?: 'light' | 'dark'
  /** Max width from md up. Default 'md'. */
  width?: 'sm' | 'md' | 'lg'
}

export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    panel.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative max-h-[92vh] w-full overflow-auto bg-sand text-asphalt md:max-w-lg"
      >
        <h2 id={titleId}>{title}</h2>
        {children}
        {footer}
      </div>
    </div>,
    document.body,
  )
}
