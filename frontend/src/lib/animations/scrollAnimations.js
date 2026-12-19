import { gsap, motion } from './gsapConfig'

const defaultTrigger = { start: 'top 85%', once: true }

/** Fade and lift one element (or a list) as it enters the viewport. */
export function revealOnScroll(targets, { y = motion.distance, delay = 0, trigger } = {}) {
  return gsap.from(targets, {
    opacity: 0,
    y,
    delay,
    duration: motion.duration.base,
    clearProps: 'opacity,transform',
    scrollTrigger: { trigger: trigger ?? targets, ...defaultTrigger },
  })
}

/** Reveal the children of a container with a controlled stagger. */
export function staggerRevealOnScroll(
  container,
  childSelector,
  { y = motion.distance, stagger = motion.stagger } = {},
) {
  return gsap.from(container.querySelectorAll(childSelector), {
    opacity: 0,
    y,
    stagger,
    duration: motion.duration.base,
    clearProps: 'opacity,transform',
    scrollTrigger: { trigger: container, ...defaultTrigger },
  })
}

/** Subtle vertical drift tied to scroll position. Keep `distance` small. */
export function parallax(el, { distance = 40 } = {}) {
  return gsap.fromTo(
    el,
    { y: -distance / 2 },
    {
      y: distance / 2,
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
    },
  )
}
