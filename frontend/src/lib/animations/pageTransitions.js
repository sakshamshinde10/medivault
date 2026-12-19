import { gsap, motion } from './gsapConfig'

/** Entrance for a routed page. Call inside useGsapContext so it is cleaned up. */
export function pageEnter(el) {
  return gsap.from(el, {
    opacity: 0,
    y: 10,
    duration: motion.duration.base * 0.8,
    clearProps: 'opacity,transform',
  })
}
