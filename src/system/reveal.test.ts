import { MAX_STEPS, REVEAL_ON, STAGGER, staggerDelay, startReveal } from './reveal'

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void

/** A stand-in IntersectionObserver the test drives by hand. */
function fakeObserver() {
  const state = { callback: null as Callback | null, observed: new Set<Element>() }
  class FakeIO {
    constructor(cb: Callback) {
      state.callback = cb
    }
    observe(el: Element) {
      state.observed.add(el)
    }
    unobserve(el: Element) {
      state.observed.delete(el)
    }
    disconnect() {
      state.observed.clear()
    }
  }
  return { state, FakeIO }
}

function marked(kind = 'rise') {
  const el = document.createElement('div')
  el.dataset.reveal = kind
  document.body.append(el)
  return el
}

function entry(target: Element, isIntersecting: boolean, bottom = 100): Partial<IntersectionObserverEntry> {
  return { target, isIntersecting, boundingClientRect: { bottom } as DOMRect }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  document.documentElement.classList.remove(REVEAL_ON)
})

describe('staggerDelay', () => {
  it('steps by STAGGER and stops growing after MAX_STEPS', () => {
    expect(staggerDelay(0)).toBe(0)
    expect(staggerDelay(2)).toBe(2 * STAGGER)
    expect(staggerDelay(50)).toBe(MAX_STEPS * STAGGER)
    expect(staggerDelay(-3)).toBe(0)
  })
})

describe('startReveal', () => {
  it('never hides anything without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const el = marked()
    const stop = startReveal()
    expect(document.documentElement.classList.contains(REVEAL_ON)).toBe(false)
    expect(el.dataset.shown).toBeUndefined()
    stop()
  })

  it('never hides anything under reduced motion', () => {
    const { FakeIO } = fakeObserver()
    vi.stubGlobal('IntersectionObserver', FakeIO)
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    )
    const stop = startReveal()
    expect(document.documentElement.classList.contains(REVEAL_ON)).toBe(false)
    stop()
  })

  it('shows what comes on screen, staggered in reading order, and ends cleanly', async () => {
    const { state, FakeIO } = fakeObserver()
    vi.stubGlobal('IntersectionObserver', FakeIO)
    const a = marked('sign')
    const b = marked()
    const c = marked()
    const stop = startReveal()
    expect(document.documentElement.classList.contains(REVEAL_ON)).toBe(true)
    expect(state.observed.size).toBe(3)

    // Reported out of order: the delays still follow the page.
    state.callback?.([entry(c, true), entry(a, true)])
    expect(a.dataset.shown).toBe('in')
    expect(c.dataset.shown).toBe('in')
    expect(a.style.getPropertyValue('--reveal-d')).toBe('')
    expect(c.style.getPropertyValue('--reveal-d')).toBe(`${STAGGER}ms`)
    expect(b.dataset.shown).toBeUndefined()
    expect(state.observed.has(a)).toBe(false)

    // Already scrolled past: shown at once, without a show.
    state.callback?.([entry(b, false, -40)])
    expect(b.dataset.shown).toBe('still')

    // Marked elements that mount later are picked up.
    const later = marked()
    await new Promise((r) => setTimeout(r, 0))
    expect(state.observed.has(later)).toBe(true)

    stop()
    expect(document.documentElement.classList.contains(REVEAL_ON)).toBe(false)
  })

  it('keeps running until the last user stops', () => {
    const { FakeIO } = fakeObserver()
    vi.stubGlobal('IntersectionObserver', FakeIO)
    const one = startReveal()
    const two = startReveal()
    one()
    one()
    expect(document.documentElement.classList.contains(REVEAL_ON)).toBe(true)
    two()
    expect(document.documentElement.classList.contains(REVEAL_ON)).toBe(false)
  })
})
