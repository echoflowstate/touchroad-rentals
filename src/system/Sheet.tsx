/**
 * Sheet: a bottom sheet on phones, a centered panel from md up.
 * Owner: SYSTEM. Props are the contract (BOOKING's request sheet and the
 * owner app use it; additions only).
 *
 * - Phones: slides up from the bottom (250 ms, ease-metal), rounded top, a
 *   drag-handle mark, at most 92% of the screen high, bottom safe area clear.
 * - From md up: a centered panel that settles in (200 ms).
 * - Traps focus, closes on Escape and on the scrim, locks page scroll while
 *   open, returns focus to the opener, is labelled by its title.
 * - Nested sheets: Escape and Tab belong to the top one.
 * - No blur filters. Still under reduced motion.
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'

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
  /** Addition: what to focus on open. Default the sheet itself (its title is read out). */
  initialFocus?: RefObject<HTMLElement | null>
  /** Addition: a short line under the title; also the dialog's description. */
  description?: ReactNode
  /** Addition: accessible name of the close button. Default 'Close'. */
  closeLabel?: string
}

const WIDTH = { sm: 'md:max-w-md', md: 'md:max-w-lg', lg: 'md:max-w-2xl' } as const

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',')

/** Open sheets, oldest first. Keys go to the last. */
const stack: object[] = []

let locks = 0
let saved: { overflow: string; paddingRight: string } | null = null

function lockScroll() {
  locks += 1
  if (locks > 1) return
  const body = document.body
  const gap = window.innerWidth - document.documentElement.clientWidth
  saved = { overflow: body.style.overflow, paddingRight: body.style.paddingRight }
  body.style.overflow = 'hidden'
  if (gap > 0) body.style.paddingRight = `${gap}px`
}

function unlockScroll() {
  locks = Math.max(0, locks - 1)
  if (locks > 0 || !saved) return
  document.body.style.overflow = saved.overflow
  document.body.style.paddingRight = saved.paddingRight
  saved = null
}

/** Tabbable elements inside a panel, in order. Prefers those that are laid out. */
export function tabbables(root: HTMLElement): HTMLElement[] {
  const all = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest('[hidden],[inert],[aria-hidden="true"]') && el.tabIndex >= 0,
  )
  const shown = all.filter((el) => el.getClientRects().length > 0)
  return shown.length ? shown : all
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  tone = 'light',
  width = 'md',
  initialFocus,
  description,
  closeLabel = 'Close',
}: SheetProps) {
  const titleId = useId()
  const descId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const token = {}
    stack.push(token)
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    lockScroll()
    ;(initialFocus?.current ?? panel.current)?.focus({ preventScroll: true })

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== token) return
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      const root = panel.current
      if (e.key !== 'Tab' || !root) return
      const items = tabbables(root)
      if (items.length === 0) {
        e.preventDefault()
        root.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const inside = active instanceof Node && root.contains(active)
      if (e.shiftKey && (!inside || active === first || active === root)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const at = stack.indexOf(token)
      if (at !== -1) stack.splice(at, 1)
      unlockScroll()
      if (opener && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [open, initialFocus])

  if (!open) return null

  const surface = tone === 'dark' ? 'bg-asphalt-800 text-line' : 'bg-sand text-asphalt'
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6">
      <div className="absolute inset-0 bg-black/70 motion-safe:animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`sheet-panel relative flex w-full flex-col rounded-t-[1.25rem] shadow-sheet outline-none motion-safe:animate-sheet-up md:rounded-2xl md:motion-safe:animate-panel-in ${surface} ${WIDTH[width]}`}
      >
        <div className="relative flex shrink-0 items-start gap-3 px-5 pb-3 pt-6 md:px-7 md:pt-6">
          <span aria-hidden="true" className="absolute inset-x-0 top-2 mx-auto h-1 w-10 rounded-full bg-current opacity-20 md:hidden" />
          <div className="min-w-0 flex-1 pt-1.5">
            <h2 id={titleId} className="t-h3 font-extrabold">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="t-small ink-2 mt-1">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ease-metal hover:bg-[var(--hover)]"
          >
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 md:px-7 md:pb-7">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-[var(--rule)] px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-7 md:pb-5">
            {footer}
          </div>
        ) : (
          <div aria-hidden="true" className="h-[env(safe-area-inset-bottom)] shrink-0" />
        )}
      </div>
    </div>,
    document.body,
  )
}
