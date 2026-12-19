import { useLayoutEffect } from 'react'
import { gsap, prefersReducedMotion } from './gsapConfig'

/**
 * Runs GSAP setup inside a scoped context and reverts everything on cleanup,
 * so tweens and ScrollTriggers never leak across route changes.
 * Setup is skipped entirely for users who prefer reduced motion
 * (animations use gsap.from, so content simply stays in its final state).
 */
export function useGsapContext(scopeRef, setup, deps = []) {
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined
    const ctx = gsap.context(() => setup(), scopeRef)
    return () => ctx.revert()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
