import { gsap, motion } from './gsapConfig'

/** Short entrance for a group of blocks on first paint. 12px lift, 0.3s, light stagger. */
export function staggerIn(container, selector, { y = 12, stagger = 0.06, delay = 0 } = {}) {
  const targets = container?.querySelectorAll(selector)
  if (!targets?.length) return null
  return gsap.from(targets, {
    opacity: 0,
    y,
    delay,
    stagger,
    duration: motion.duration.base * 0.7,
    clearProps: 'opacity,transform',
  })
}
