/**
 * Motion and media hooks. Every animated surface asks useReducedMotion first;
 * with it on, everything still renders, just still.
 * Owner: SYSTEM.
 *
 * Feel: UI answers in 150 to 300 ms with ease-metal (quick out, firm stop, no
 * bounce, no overshoot). Taps answer within 100 ms.
 */
import { useEffect, useState, type RefObject } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && !!window.matchMedia ? window.matchMedia(query).matches : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const media = window.matchMedia(query)
    const onChange = () => setMatches(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [query])
  return matches
}

export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED)
}

/** Non-hook read, for code outside React (the world, the beam). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(REDUCED).matches
}

/** Desktop pointer: a fine pointer that can hover. Card lean is desktop only. */
export const FINE_POINTER = '(hover: hover) and (pointer: fine)'

/** The metal ease, for code that animates outside CSS (WAAPI, canvas). */
export const EASE_METAL = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/**
 * True once the element has come on screen (and stays true). Without an
 * IntersectionObserver it is true at once, so nothing waits on it.
 */
export function useInView(ref: RefObject<Element | null>, rootMargin = '0px 0px -12% 0px'): boolean {
  const [seen, setSeen] = useState(() => typeof window === 'undefined' || typeof IntersectionObserver !== 'function')
  useEffect(() => {
    const el = ref.current
    if (seen || !el || typeof IntersectionObserver !== 'function') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      { rootMargin },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref, rootMargin, seen])
  return seen
}
