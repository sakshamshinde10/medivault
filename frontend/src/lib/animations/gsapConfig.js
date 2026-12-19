import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

/** Shared motion language. Keep durations short; never animate for its own sake. */
export const motion = Object.freeze({
  duration: { micro: 0.18, base: 0.45, slow: 0.7 },
  ease: { out: 'power3.out', inOut: 'power2.inOut' },
  stagger: 0.08,
  distance: 24,
})

gsap.defaults({ ease: motion.ease.out, duration: motion.duration.base })

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export { gsap, ScrollTrigger }
