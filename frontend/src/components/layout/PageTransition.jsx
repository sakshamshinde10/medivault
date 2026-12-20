import { useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { pageEnter } from '@/lib/animations/pageTransitions'
import { useGsapContext } from '@/lib/animations/useGsapContext'

/** Soft entrance whenever the route changes. Short by design so navigation never feels slow. */
export function PageTransition({ children }) {
  const ref = useRef(null)
  const { pathname } = useLocation()

  useGsapContext(ref, () => {
    if (!/^\/(login|register)\/?$/i.test(pathname)) pageEnter(ref.current)
  }, [pathname])

  return <div ref={ref}>{children}</div>
}
