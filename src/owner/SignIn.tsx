/**
 * Sign in with the owner passcode. Signed-in state comes only from the server.
 * Owner: OWNER.
 */
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '../client/http'
import { Logo } from '../system/Logo'
import { siteConfig } from '../site.config'
import { ownerApi } from './api'
import { Button } from '../system/Button'
import { cx, Notice } from './ui'

export const SIGN_IN_TEXT = {
  closed: 'Sign-in is closed: the owner passcode is not set on the site yet.',
  wrong: 'That passcode is not right.',
  tooMany: 'Too many tries. Wait 15 minutes and try again.',
  network: 'We could not reach the server. Check the connection and try again.',
  expired: 'You were signed out. Sign in again to carry on.',
} as const

function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center bg-black px-5 pb-10 pt-[max(3rem,env(safe-area-inset-top))] text-line">
      <Logo height={40} />
      <div className="mt-10 w-full max-w-sm">{children}</div>
    </main>
  )
}

export function SignInClosed() {
  return (
    <Frame>
      <h1 className="font-display text-2xl font-extrabold">{siteConfig.ownerAppName}</h1>
      <p className="mt-4 text-lg leading-relaxed text-line-dim">{SIGN_IN_TEXT.closed}</p>
    </Frame>
  )
}

interface SignInProps {
  onSignedIn: () => void
  onClosed: () => void
  /** Why she is here again, if she was signed in a moment ago. */
  notice?: string | null
}

export function SignIn({ onSignedIn, onClosed, notice }: SignInProps) {
  const id = useId()
  const [passcode, setPasscode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !passcode) return
    setBusy(true)
    setError(null)
    try {
      const session = await ownerApi.login(passcode)
      if (!session.configured) onClosed()
      else if (session.signedIn) onSignedIn()
      else setError(SIGN_IN_TEXT.wrong)
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'SERVER'
      if (code === 'OWNER_SIGNIN_CLOSED') onClosed()
      else if (code === 'WRONG_PASSCODE') setError(SIGN_IN_TEXT.wrong)
      else if (code === 'TOO_MANY_TRIES') setError(SIGN_IN_TEXT.tooMany)
      else if (code === 'NETWORK') setError(SIGN_IN_TEXT.network)
      else setError(err instanceof ApiError && err.message ? err.message : SIGN_IN_TEXT.network)
      setPasscode('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Frame>
      <h1 className="font-display text-2xl font-extrabold">{siteConfig.ownerAppName}</h1>
      <p className="mt-2 text-silver">Requests, the planner, prices and alerts.</p>
      {notice && !error ? <Notice tone="info" className="mt-6">{notice}</Notice> : null}
      <form onSubmit={submit} className="mt-6" noValidate>
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-silver-light">
          Passcode
        </label>
        <input
          id={id}
          type="password"
          name="passcode"
          autoComplete="current-password"
          enterKeyHint="go"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cx(
            'min-h-[56px] w-full rounded-plate border-2 border-asphalt-600 bg-asphalt-800 px-4 text-xl tracking-[0.2em] text-line',
            'focus:border-blue-tint focus:outline-none aria-[invalid=true]:border-sunset',
          )}
        />
        {error ? (
          <p id={`${id}-error`} role="alert" className="mt-3 font-medium text-line">
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-sunset align-middle" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" full className="mt-6" busy={busy} disabled={!passcode}>
          Sign in
        </Button>
      </form>
    </Frame>
  )
}
