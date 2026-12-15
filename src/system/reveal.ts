/**
 * Reveal: things rise, swing or settle into place the first time they come on
 * screen. Owner: SYSTEM.
 *
 * Mark an element with data-reveal (index.css draws each kind):
 *   rise   lifts a little and fades in (cards, blocks of text)
 *   fade   fades in only: for silver type, whose light is a fixed background
 *   sign   swings down from its top edge, like a sign hung on a gantry
 *   flip   turns in on its upright axis, like a plate on a post
 *   plate  settles from slightly small
 *   wipe   draws in from the left (thin lines only)
 *
 * One IntersectionObserver for the whole page, and one MutationObserver that
 * finds marked elements as pages mount. Elements that come on screen together
 * are staggered in reading order. Things already scrolled past show at once.
 * The 3D turns exist only while they animate: at rest every element is flat.
 *
 * Nothing is ever hidden unless the reveal can run: the class that hides
 * unrevealed elements (html.reveal-on) is set only with IntersectionObserver
 * and without reduced motion.
 */
import { prefersReducedMotion } from './motion'

export const REVEAL_ON = 'reveal-on'
/** ms between elements that come on screen together. */
export const STAGGER = 75
/** At most this many steps of stagger, so a long row never keeps anyone waiting. */
export const MAX_STEPS = 7

let users = 0
let io: IntersectionObserver | null = null
let mo: MutationObserver | null = null

/** The delay for the i-th element of a batch, in ms. */
export function staggerDelay(i: number): number {
  return Math.min(Math.max(0, i), MAX_STEPS) * STAGGER
}

/** Reading order: a before b in the document. */
function byDocument(a: Element, b: Element): number {
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

function show(el: Element, animate: boolean, delay: number) {
  const h = el as HTMLElement
  if (animate && delay > 0) h.style.setProperty('--reveal-d', `${delay}ms`)
  h.dataset.shown = animate ? 'in' : 'still'
}

function watch(root: Document | Element) {
  if (!io) return
  if (root instanceof Element && root.matches('[data-reveal]:not([data-shown])')) io.observe(root)
  root.querySelectorAll('[data-reveal]:not([data-shown])').forEach((el) => io?.observe(el))
}

/** Start the reveal for the page (counted: the last stop ends it). Returns the stop. */
export function startReveal(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  users += 1
  if (users === 1) begin()
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    users -= 1
    if (users === 0) end()
  }
}

function begin() {
  if (typeof IntersectionObserver !== 'function' || prefersReducedMotion()) return
  document.documentElement.classList.add(REVEAL_ON)
  io = new IntersectionObserver(
    (entries) => {
      const coming = entries
        .filter((e) => e.isIntersecting)
        .map((e) => e.target)
        .sort(byDocument)
      coming.forEach((el, i) => {
        io?.unobserve(el)
        show(el, true, staggerDelay(i))
      })
      for (const e of entries) {
        // Already scrolled past (a jump to an anchor, a restored scroll): no show behind the reader's back.
        if (!e.isIntersecting && e.boundingClientRect.bottom <= 0) {
          io?.unobserve(e.target)
          show(e.target, false, 0)
        }
      }
    },
    { rootMargin: '0px 0px -6% 0px' },
  )
  watch(document)
  if (typeof MutationObserver === 'function') {
    mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (n instanceof Element) watch(n)
        })
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })
  }
}

function end() {
  io?.disconnect()
  mo?.disconnect()
  io = null
  mo = null
  document.documentElement.classList.remove(REVEAL_ON)
}
