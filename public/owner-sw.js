/*
 * Touch Road Owner: alerts only.
 * Shows each push message (title, body and tag from its JSON) with the owner
 * icon, and on a tap focuses an open /owner window or opens the message's url.
 * It keeps no copies of anything and never answers page or API requests.
 * Owner: OWNER.
 */

const ICON = '/owner-icon-192.png'
const HOME = '/owner'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

function readPayload(event) {
  if (!event.data) return {}
  try {
    const data = event.data.json()
    return data && typeof data === 'object' ? data : {}
  } catch {
    return { body: event.data.text() }
  }
}

/** Only places inside the owner app. */
function ownerUrl(value) {
  try {
    const url = new URL(typeof value === 'string' && value ? value : HOME, self.location.origin)
    if (url.origin === self.location.origin && url.pathname.startsWith(HOME)) return url
  } catch {
    /* fall through to the app's home */
  }
  return new URL(HOME, self.location.origin)
}

self.addEventListener('push', (event) => {
  const data = readPayload(event)
  const title = typeof data.title === 'string' && data.title ? data.title : 'New alert'
  const options = {
    body: typeof data.body === 'string' ? data.body : '',
    icon: ICON,
    badge: ICON,
    data: { url: ownerUrl(data.url).pathname },
  }
  if (typeof data.tag === 'string' && data.tag) {
    options.tag = data.tag
    options.renotify = true
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = ownerUrl(event.notification.data && event.notification.data.url)
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        const at = new URL(client.url)
        if (at.origin === target.origin && at.pathname.startsWith(HOME)) {
          await client.focus()
          client.postMessage({ type: 'tr-owner-open', url: target.pathname })
          return
        }
      }
      await self.clients.openWindow(target.href)
    })(),
  )
})
