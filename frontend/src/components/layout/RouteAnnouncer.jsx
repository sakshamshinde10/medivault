import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/**
 * After each navigation: gives the page a distinct title (its h1) and moves focus to the content
 * region, so screen reader and keyboard users start at the top of the new page, not in the old nav.
 * The first load is left alone so the browser's own focus behaviour applies.
 */
export function RouteAnnouncer() {
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const first = useRef(true)

  useEffect(() => {
    const isFirst = first.current
    first.current = false
    // Lazy routes may still be loading; wait for the heading to exist.
    const timer = setTimeout(() => {
      const heading = document.querySelector('main h1, #main h1')?.textContent?.trim()
      document.title = heading ? `${heading} · MediVault` : 'MediVault'
      const typing = document.activeElement?.matches?.('input, textarea, select, [contenteditable]')
      if (!isFirst && !typing) document.getElementById('main')?.focus({ preventScroll: true })
    }, 700)
    return () => clearTimeout(timer)
  }, [pathname, i18n.language])

  return null
}
