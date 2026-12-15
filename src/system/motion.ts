/**
 * Motion and media hooks. Every animated surface asks useReducedMotion first;
 * with it on, everything still renders, just still.
 * Owner: SYSTEM.
 */
import { useEffect, useState } from 'react'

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
