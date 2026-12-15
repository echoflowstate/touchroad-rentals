import { existsSync, readFileSync } from 'node:fs'
import { siteConfig } from '../site.config'
import { sentText } from './Alerts'
import { isIOS, keyToBytes, needsHomeScreen } from './push'

declare const process: { cwd(): string }
const ROOT = process.cwd()
const SW = readFileSync(`${ROOT}/public/owner-sw.js`, 'utf8')

type Handler = (event: Record<string, unknown>) => void

/** Runs the worker's code against a stand-in for its global scope. */
function loadWorker(windows: { url: string }[] = []) {
  const handlers: Record<string, Handler> = {}
  const shown: { title: string; options: Record<string, unknown> }[] = []
  const focused: string[] = []
  const posted: unknown[] = []
  const opened: string[] = []
  const scope = {
    location: { origin: 'https://touchroad.test' },
    addEventListener: (type: string, fn: Handler) => {
      handlers[type] = fn
    },
    skipWaiting: () => undefined,
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options })
      },
    },
    clients: {
      claim: async () => undefined,
      matchAll: async () =>
        windows.map((w) => ({
          url: w.url,
          focus: async () => {
            focused.push(w.url)
          },
          postMessage: (m: unknown) => posted.push(m),
        })),
      openWindow: async (url: string) => {
        opened.push(url)
      },
    },
  }
  new Function('self', SW)(scope)
  const waits: Promise<unknown>[] = []
  const fire = async (type: string, event: Record<string, unknown>) => {
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) })
    await Promise.all(waits)
  }
  return { handlers, shown, focused, posted, opened, fire }
}

const pushEvent = (payload: unknown) => ({ data: { json: () => payload, text: () => JSON.stringify(payload) } })

describe('the owner service worker', () => {
  it('handles push and notification taps, and has no fetch handler and no cache', () => {
    expect(SW).toMatch(/addEventListener\(\s*'push'/)
    expect(SW).toMatch(/addEventListener\(\s*'notificationclick'/)
    expect(SW).not.toMatch(/addEventListener\(\s*['"]fetch['"]/)
    expect(SW).not.toMatch(/onfetch/)
    expect(SW).not.toMatch(/caches\./)
    expect(Object.keys(loadWorker().handlers).sort()).toEqual(['activate', 'install', 'notificationclick', 'push'])
  })

  it('shows the title, body and tag from the payload with the owner icon', async () => {
    const worker = loadWorker()
    await worker.fire('push', pushEvent({ title: 'New request', body: 'Car, dates. Ref TR-00001.', url: '/owner', tag: 'req-TR-00001' }))
    expect(worker.shown).toEqual([
      {
        title: 'New request',
        options: expect.objectContaining({
          body: 'Car, dates. Ref TR-00001.',
          tag: 'req-TR-00001',
          icon: '/owner-icon-192.png',
          data: { url: '/owner' },
        }),
      },
    ])
  })

  it('keeps a tap inside the owner app', async () => {
    const worker = loadWorker()
    await worker.fire('push', pushEvent({ title: 'x', body: 'y', url: 'https://elsewhere.test/owner' }))
    expect(worker.shown[0].options.data).toEqual({ url: '/owner' })
  })

  it('focuses an open /owner window on a tap', async () => {
    const worker = loadWorker([{ url: 'https://touchroad.test/' }, { url: 'https://touchroad.test/owner/calendar' }])
    let closed = false
    await worker.fire('notificationclick', { notification: { data: { url: '/owner' }, close: () => (closed = true) } })
    expect(closed).toBe(true)
    expect(worker.focused).toEqual(['https://touchroad.test/owner/calendar'])
    expect(worker.posted).toEqual([{ type: 'tr-owner-open', url: '/owner' }])
    expect(worker.opened).toEqual([])
  })

  it('opens the payload url when no owner window is open', async () => {
    const worker = loadWorker([{ url: 'https://touchroad.test/trips' }])
    await worker.fire('notificationclick', { notification: { data: { url: '/owner' }, close: () => undefined } })
    expect(worker.opened).toEqual(['https://touchroad.test/owner'])
  })
})

describe('the owner manifest and icons', () => {
  const manifest = JSON.parse(readFileSync(`${ROOT}/public/owner.webmanifest`, 'utf8')) as {
    name: string
    short_name: string
    start_url: string
    scope: string
    display: string
    background_color: string
    theme_color: string
    icons: { src: string; sizes: string }[]
  }

  it('opens on /owner as its own app', () => {
    expect(manifest.start_url).toBe('/owner')
    expect(manifest.scope).toBe('/owner')
    expect(manifest.name).toBe(siteConfig.ownerAppName)
    expect(manifest.short_name).toBe('TR Owner')
    expect(manifest.display).toBe('standalone')
    expect(manifest.background_color).toBe('#000000')
    expect(manifest.theme_color).toBe('#000000')
  })

  it('points at icons that exist at their stated sizes', () => {
    const files = [...manifest.icons.map((i) => ({ src: i.src, size: Number(i.sizes.split('x')[0]) })), { src: '/owner-apple-touch-icon.png', size: 180 }]
    for (const { src, size } of files) {
      const path = `${ROOT}/public${src}`
      expect(existsSync(path)).toBe(true)
      const png = readFileSync(path)
      expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
      expect(png.readUInt32BE(16)).toBe(size)
      expect(png.readUInt32BE(20)).toBe(size)
    }
  })
})

describe('alerts on this phone', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'

  it('asks iPhones in the browser to add the app to the home screen first', () => {
    expect(isIOS({ userAgent: IPHONE })).toBe(true)
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
    expect(isIOS({ userAgent: ANDROID })).toBe(false)
    expect(needsHomeScreen({ userAgent: IPHONE })).toBe(true)
    expect(needsHomeScreen({ userAgent: IPHONE, standalone: true })).toBe(false)
    expect(needsHomeScreen({ userAgent: ANDROID })).toBe(false)
  })

  it('turns the base64url VAPID key into bytes', () => {
    expect([...keyToBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239])
  })

  it('says how many devices a test reached', () => {
    expect(sentText(1)).toBe('Sent to 1 device.')
    expect(sentText(3)).toBe('Sent to 3 devices.')
  })
})
