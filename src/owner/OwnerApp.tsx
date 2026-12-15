/**
 * The owner app at /owner: its own lazy chunk, its own shell, no 3D. Made for
 * a phone in one hand. App mounts it at /owner/* outside the site shell.
 *
 *   /owner            Requests
 *   /owner/calendar   Calendar (the planner)
 *   /owner/cars       Cars
 *   /owner/rules      Rules
 *   /owner/reviews    Reviews
 *   /owner/alerts     Alerts
 *
 * Signed-in state comes only from the server: GET /api/owner/session first,
 * and any later 401 goes back to sign in.
 * Owner: OWNER.
 */
import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { ApiError } from '../client/http'
import { Logo } from '../system/Logo'
import Alerts from './Alerts'
import { onSignedOut, ownerApi, problemText } from './api'
import Calendar from './Calendar'
import Cars from './Cars'
import { OwnerDataProvider } from './data'
import { useOwnerHead } from './head'
import Requests from './Requests'
import Reviews from './Reviews'
import Rules from './Rules'
import { Shell } from './Shell'
import { SIGN_IN_TEXT, SignIn, SignInClosed } from './SignIn'
import { Notice } from './ui'

type Auth = 'checking' | 'closed' | 'out' | 'in'

/** Message type the service worker posts when an alert is tapped while the app is open. */
export const OPEN_MESSAGE = 'tr-owner-open'

export default function OwnerApp() {
  useOwnerHead()
  const navigate = useNavigate()
  const [auth, setAuth] = useState<Auth>('checking')
  const [notice, setNotice] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutProblem, setSignOutProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    ownerApi
      .session()
      .then((s) => {
        if (live) setAuth(!s.configured ? 'closed' : s.signedIn ? 'in' : 'out')
      })
      .catch((e: unknown) => {
        if (!live) return
        if (e instanceof ApiError && e.code === 'OWNER_SIGNIN_CLOSED') setAuth('closed')
        else {
          setNotice(problemText(e))
          setAuth('out')
        }
      })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    onSignedOut((reason) => {
      if (reason === 'closed') setAuth('closed')
      else {
        setNotice(SIGN_IN_TEXT.expired)
        setAuth('out')
      }
    })
    return () => onSignedOut(null)
  }, [])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const container = navigator.serviceWorker
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: unknown; url?: unknown } | null
      if (data && data.type === OPEN_MESSAGE && typeof data.url === 'string' && data.url.startsWith('/owner')) navigate(data.url)
    }
    container.addEventListener('message', onMessage)
    return () => container.removeEventListener('message', onMessage)
  }, [navigate])

  const signOut = useCallback(async () => {
    setSigningOut(true)
    setSignOutProblem(null)
    try {
      await ownerApi.logout()
      setNotice(null)
      setAuth('out')
    } catch (e) {
      setSignOutProblem(problemText(e))
    } finally {
      setSigningOut(false)
    }
  }, [])

  if (auth === 'checking') {
    return (
      <main className="flex min-h-[100dvh] items-start justify-center bg-black pt-[max(3rem,env(safe-area-inset-top))]" aria-busy="true">
        <Logo height={40} />
        <span className="sr-only">Checking sign-in</span>
      </main>
    )
  }
  if (auth === 'closed') return <SignInClosed />
  if (auth === 'out') {
    return (
      <SignIn
        notice={notice}
        onClosed={() => setAuth('closed')}
        onSignedIn={() => {
          setNotice(null)
          setAuth('in')
        }}
      />
    )
  }

  return (
    <OwnerDataProvider>
      {signOutProblem ? (
        <div className="fixed inset-x-0 top-0 z-40 p-2">
          <Notice tone="error" className="mx-auto max-w-3xl">
            {signOutProblem}
          </Notice>
        </div>
      ) : null}
      <Routes>
        <Route element={<Shell onSignOut={() => void signOut()} signingOut={signingOut} />}>
          <Route index element={<Requests />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="cars" element={<Cars />} />
          <Route path="rules" element={<Rules />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="*" element={<Navigate to="/owner" replace />} />
        </Route>
      </Routes>
    </OwnerDataProvider>
  )
}
