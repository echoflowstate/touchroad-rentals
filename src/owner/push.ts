/**
 * Web push on this phone: the service worker at /owner-sw.js (scope /owner),
 * the browser's permission, the VAPID key from the server, and the
 * subscription the server sends alerts to.
 * Owner: OWNER.
 */
import type { PushSubscriptionJSONShape } from '../shared/types'
import { ownerApi } from './api'

export const SW_URL = '/owner-sw.js'
export const SW_SCOPE = '/owner'

export type PushState = 'checking' | 'install' | 'unsupported' | 'blocked' | 'off' | 'on'

interface NavigatorLike {
  userAgent: string
  platform?: string
  maxTouchPoints?: number
  standalone?: boolean
}

/** iPhone, iPod or iPad (iPads report a Mac platform with touch). */
export function isIOS(nav: NavigatorLike = navigator): boolean {
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1)
}

/** Opened from the home screen as its own app. */
export function isStandalone(nav: NavigatorLike = navigator): boolean {
  if (nav.standalone === true) return true
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(display-mode: standalone)').matches
}

/** iPhones allow web push only for a web app added to the home screen. */
export function needsHomeScreen(nav: NavigatorLike = navigator): boolean {
  return isIOS(nav) && !isStandalone(nav)
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** The VAPID public key (base64url) as the bytes pushManager.subscribe wants. */
export function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE })
  return navigator.serviceWorker.ready
}

async function existingSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE)
  return reg ? reg.pushManager.getSubscription() : null
}

/** Where this phone stands now. Registers the worker so a later tap goes straight to the permission prompt. */
export async function readPushState(): Promise<PushState> {
  if (needsHomeScreen()) return 'install'
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE })
    return (await existingSubscription()) ? 'on' : 'off'
  } catch {
    return 'unsupported'
  }
}

/** Permission, key, subscription, and the server's copy. Call from a tap. */
export async function turnOnPush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'blocked'
  if (permission !== 'granted') return 'off'
  const reg = await registration()
  const { publicKey } = await ownerApi.pushKey()
  const key = keyToBytes(publicKey)
  let subscription = await reg.pushManager.getSubscription()
  if (subscription) {
    // A subscription made with another key cannot be reused.
    const current = subscription.options.applicationServerKey
    const same = current && new Uint8Array(current).join(',') === key.join(',')
    if (!same) {
      await subscription.unsubscribe()
      subscription = null
    }
  }
  subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await ownerApi.pushSubscribe(subscription.toJSON() as PushSubscriptionJSONShape)
  return 'on'
}

/** Off on this phone: the server forgets it and the browser drops it. */
export async function turnOffPush(): Promise<PushState> {
  const subscription = await existingSubscription()
  if (!subscription) return 'off'
  try {
    await ownerApi.pushUnsubscribe(subscription.endpoint)
  } finally {
    await subscription.unsubscribe()
  }
  return 'off'
}
