import Lenis from 'lenis'
import { gsap, ScrollTrigger, prefersReducedMotion } from './gsapConfig'

let instance = null

/**
 * Starts Lenis and drives it from GSAP's ticker so ScrollTrigger stays in sync.
 * Used only on long-form public pages; the application shell keeps native scrolling.
 */
export function startSmoothScroll() {
  if (instance || prefersReducedMotion()) return null

  const lenis = new Lenis({ lerp: 0.1, smoothWheel: true })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (time) => lenis.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)

  instance = {
    lenis,
    destroy() {
      gsap.ticker.remove(tick)
      lenis.destroy()
      instance = null
    },
  }
  return instance
}

export function stopSmoothScroll() {
  instance?.destroy()
}

/** Scroll to the top, immediately. Works with or without Lenis. */
export function scrollToTop() {
  if (instance) instance.lenis.scrollTo(0, { immediate: true })
  else window.scrollTo(0, 0)
}

/** Scroll to an element or selector (e.g. "#features"). Keeps anchor navigation working under Lenis. */
export function scrollToTarget(target, { offset = -80 } = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target
  if (!el) return false
  if (instance) instance.lenis.scrollTo(el, { offset })
  else el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  return true
}
