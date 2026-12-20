import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * After each route change, moves keyboard/screen-reader focus to the main content region while
 * keeping the browser tab title and favicon permanently branded as MediVault.
 */
export function RouteAnnouncer() {
  const { pathname } = useLocation()
  const first = useRef(true)

  useEffect(() => {
    const isFirst = first.current
    first.current = false
    const timer = setTimeout(() => {
      const typing = document.activeElement?.matches?.('input, textarea, select, [contenteditable]')
      if (!isFirst && !typing) document.getElementById('main')?.focus({ preventScroll: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [pathname])

  return null
}
