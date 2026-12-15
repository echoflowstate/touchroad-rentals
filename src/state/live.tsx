/**
 * Live state. The page paints from the bundle (defaultState) and never waits
 * for the API; GET /api/state lands on top when it arrives, and again when the
 * tab comes back into view.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { API } from '../shared/api'
import { todayInChicago } from '../shared/dates'
import { defaultState } from '../shared/state'
import type { PublicState } from '../shared/types'
import { apiFetch } from '../client/http'

export type LiveStatus = 'base' | 'live' | 'offline'

interface LiveValue {
  state: PublicState
  status: LiveStatus
  /** Fetch now. Resolves with the new state, or the current one if the fetch failed. */
  refresh: () => Promise<PublicState>
}

const LiveContext = createContext<LiveValue | null>(null)

const MIN_GAP_MS = 15_000

export function LiveStateProvider({ children, initial }: { children: ReactNode; initial?: PublicState }) {
  const [state, setState] = useState<PublicState>(() => initial ?? defaultState(todayInChicago()))
  const [status, setStatus] = useState<LiveStatus>(initial ? 'live' : 'base')
  const stateRef = useRef(state)
  stateRef.current = state
  const lastFetch = useRef(0)
  const inflight = useRef<Promise<PublicState> | null>(null)

  const refresh = useCallback(() => {
    if (inflight.current) return inflight.current
    lastFetch.current = Date.now()
    const run = apiFetch<PublicState>(API.state)
      .then((next) => {
        setState(next)
        setStatus('live')
        return next
      })
      .catch(() => {
        setStatus((s) => (s === 'live' ? 'live' : 'offline'))
        return stateRef.current
      })
      .finally(() => {
        inflight.current = null
      })
    inflight.current = run
    return run
  }, [])

  useEffect(() => {
    if (initial) return
    // After first paint: the page is already drawn from the bundle.
    const id = window.setTimeout(() => void refresh(), 0)
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch.current > MIN_GAP_MS) void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [initial, refresh])

  const value = useMemo(() => ({ state, status, refresh }), [state, status, refresh])
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>
}

export function useLive(): LiveValue {
  const value = useContext(LiveContext)
  if (!value) throw new Error('useLive must be used inside LiveStateProvider')
  return value
}
