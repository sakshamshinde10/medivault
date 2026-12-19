import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { ScrollTrigger } from '@/lib/animations/gsapConfig'
import { scrollToTarget, scrollToTop } from '@/lib/animations/smoothScroll'

/** Restores scroll on navigation and keeps #anchor links and ScrollTrigger positions correct. */
export function ScrollManager() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    // Wait a frame so the new route has painted before measuring.
    const frame = requestAnimationFrame(() => {
      if (hash) scrollToTarget(hash)
      else scrollToTop()
      ScrollTrigger.refresh()
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash])

  return null
}
