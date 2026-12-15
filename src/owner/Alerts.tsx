/**
 * Alerts: web push on this phone for new requests and paid deposits.
 * iPhones allow web push only for a web app added to the home screen, so on an
 * iPhone in the browser the steps come first.
 * Owner: OWNER.
 */
import { useEffect, useState } from 'react'
import { siteConfig } from '../site.config'
import { MarkerPlate } from '../system/signs'
import { ownerApi, problemText } from './api'
import { readPushState, turnOffPush, turnOnPush, type PushState } from './push'
import { ScreenHeader } from './Shell'
import { Button } from '../system/Button'
import { cx, Notice } from './ui'

export function sentText(sent: number): string {
  return `Sent to ${sent} ${sent === 1 ? 'device' : 'devices'}.`
}

const PLATE: Record<PushState, { word: string; line: string; tone: string }> = {
  checking: { word: '...', line: 'Checking this phone.', tone: 'border-asphalt-500 text-silver' },
  install: {
    word: 'Add to Home Screen',
    line: 'On an iPhone, alerts work once this app is on the home screen.',
    tone: 'border-asphalt-500 text-line',
  },
  unsupported: { word: 'Not supported', line: 'This browser cannot show web alerts.', tone: 'border-asphalt-500 text-silver-light' },
  blocked: {
    word: 'Blocked',
    line: 'Notifications are blocked for this site in the browser settings. Allow them there, then come back here.',
    tone: 'border-sunset text-line',
  },
  off: { word: 'Off', line: 'Alerts are off on this phone.', tone: 'border-asphalt-500 text-line' },
  on: { word: 'On', line: 'Alerts are on for this phone: new requests and paid deposits.', tone: 'border-blue-tint text-line' },
}

export default function Alerts() {
  const [state, setState] = useState<PushState>('checking')
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let live = true
    readPushState().then((s) => {
      if (live) setState(s)
    })
    return () => {
      live = false
    }
  }, [])

  async function run(what: 'on' | 'off' | 'test') {
    setBusy(what)
    setNotice(null)
    try {
      if (what === 'on') {
        const next = await turnOnPush()
        setState(next)
        if (next === 'on') setNotice({ tone: 'ok', text: 'Alerts are on. Send a test to see one.' })
      } else if (what === 'off') {
        setState(await turnOffPush())
        setNotice({ tone: 'ok', text: 'Alerts are off on this phone.' })
      } else {
        const { sent } = await ownerApi.pushTest()
        setNotice({ tone: 'ok', text: sentText(sent) })
      }
    } catch (err) {
      setNotice({ tone: 'error', text: problemText(err) })
      if (what !== 'test') setState(await readPushState())
    } finally {
      setBusy(null)
    }
  }

  const plate = PLATE[state]
  return (
    <>
      <ScreenHeader title="Alerts" sub="A note on this phone for each new request and each paid deposit." />
      <div className="mx-auto max-w-3xl space-y-5 px-4">
        <div className={cx('rounded-sign border-2 bg-asphalt-800 p-5', plate.tone)} aria-live="polite">
          <p className="font-display text-xs font-bold uppercase tracking-sign text-silver">Alerts on this phone</p>
          <p className="mt-1 font-display text-4xl font-black leading-none">{plate.word}</p>
          <p className="mt-3 text-line-dim">{plate.line}</p>
        </div>

        {state === 'install' ? (
          <section aria-labelledby="install-steps" className="rounded-sign border border-asphalt-600 bg-asphalt-800 p-5">
            <h2 id="install-steps" className="font-display text-lg font-bold">
              Turn on alerts on this phone
            </h2>
            <p className="mt-1 text-sm text-silver">iPhones allow web alerts only for an app added to the home screen.</p>
            <ol className="mt-4 space-y-4">
              {[
                'In Safari, tap Share (the square with the arrow pointing up).',
                'Scroll down and tap Add to Home Screen, then Add.',
                `Open ${siteConfig.ownerAppName} from the home screen, sign in, and come back here to Alerts.`,
              ].map((step, i) => (
                <li key={step} className="flex gap-3">
                  <MarkerPlate n={i + 1} className="shrink-0" />
                  <span className="text-line">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {state === 'off' ? (
          <Button variant="primary" size="lg" full className="whitespace-normal" onClick={() => void run('on')} busy={busy === 'on'} disabled={busy !== null}>
            Turn on alerts on this phone
          </Button>
        ) : null}

        {state === 'on' ? (
          <div className="grid gap-3">
            <Button variant="primary" size="lg" full onClick={() => void run('test')} busy={busy === 'test'} disabled={busy !== null}>
              Send a test
            </Button>
            <Button variant="secondary" full onClick={() => void run('off')} busy={busy === 'off'} disabled={busy !== null}>
              Turn off on this phone
            </Button>
          </div>
        ) : null}

        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

        <p className="text-sm text-silver-deep">
          Alerts carry the car, the dates and the reference only, never the customer&apos;s details. Each phone turns
          alerts on for itself.
        </p>
      </div>
    </>
  )
}
