/**
 * While the owner app is on screen, the page head belongs to it: its own
 * manifest and icon so "Add to Home Screen" installs Touch Road Owner opening
 * on /owner, the web-app tags iPhones read, and noindex. Everything is put
 * back exactly as it was on unmount.
 * Owner: OWNER.
 */
import { useEffect } from 'react'
import { siteConfig } from '../site.config'

export const OWNER_MANIFEST = '/owner.webmanifest'
export const OWNER_TOUCH_ICON = '/owner-apple-touch-icon.png'

type Undo = () => void

function setTag(selector: string, create: () => HTMLElement, attr: string, value: string): Undo {
  const found = document.head.querySelector<HTMLElement>(selector)
  if (found) {
    const before = found.getAttribute(attr)
    found.setAttribute(attr, value)
    return () => {
      if (before === null) found.removeAttribute(attr)
      else found.setAttribute(attr, before)
    }
  }
  const el = create()
  el.setAttribute(attr, value)
  document.head.appendChild(el)
  return () => el.remove()
}

function link(rel: string): () => HTMLElement {
  return () => {
    const el = document.createElement('link')
    el.rel = rel
    return el
  }
}

function meta(name: string): () => HTMLElement {
  return () => {
    const el = document.createElement('meta')
    el.name = name
    return el
  }
}

export function applyOwnerHead(): Undo {
  const undos: Undo[] = [
    setTag('link[rel="manifest"]', link('manifest'), 'href', OWNER_MANIFEST),
    setTag('link[rel="apple-touch-icon"]', link('apple-touch-icon'), 'href', OWNER_TOUCH_ICON),
    setTag('meta[name="apple-mobile-web-app-capable"]', meta('apple-mobile-web-app-capable'), 'content', 'yes'),
    setTag('meta[name="mobile-web-app-capable"]', meta('mobile-web-app-capable'), 'content', 'yes'),
    setTag('meta[name="apple-mobile-web-app-title"]', meta('apple-mobile-web-app-title'), 'content', siteConfig.ownerAppName),
    setTag(
      'meta[name="apple-mobile-web-app-status-bar-style"]',
      meta('apple-mobile-web-app-status-bar-style'),
      'content',
      'black',
    ),
    setTag('meta[name="robots"]', meta('robots'), 'content', 'noindex'),
  ]
  const title = document.title
  document.title = siteConfig.ownerAppName
  return () => {
    document.title = title
    for (const undo of undos.reverse()) undo()
  }
}

export function useOwnerHead(): void {
  useEffect(() => applyOwnerHead(), [])
}
