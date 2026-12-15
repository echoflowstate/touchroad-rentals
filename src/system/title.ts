/**
 * The document title for a page: 'How it works - Touch Road Rentals'.
 * Without a page title it is the site's own title from siteConfig.meta.
 * Owner: SYSTEM.
 */
import { useEffect } from 'react'
import { siteConfig } from '../site.config'

export function pageTitle(title?: string): string {
  return title ? `${title} - ${siteConfig.name}` : siteConfig.meta.title
}

export function usePageTitle(title?: string): void {
  useEffect(() => {
    const before = document.title
    document.title = pageTitle(title)
    return () => {
      document.title = before
    }
  }, [title])
}
