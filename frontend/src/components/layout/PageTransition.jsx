import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

/** Soft entrance whenever the route changes. Short by design so navigation never feels slow. */
export function PageTransition({ children }) {
  const ref = useRef(null)
  const { pathname } = useLocation()

  useEffect(() => {
    if (/^\/(login|register|forgot-password|reset-password)\/?$/i.test(pathname) ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = ref.current?.animate(
      [{ opacity: 0.7, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, easing: 'ease-out' },
    )
    return () => animation?.cancel()
  }, [pathname])

  return <div ref={ref}>{children}</div>
}
