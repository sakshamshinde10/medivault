import { gsap, motion } from './gsapConfig'

/**
 * Text is revealed block by block (eyebrow, heading, paragraph, actions) rather than by
 * splitting into characters. Splitting breaks Devanagari glyph shaping in Hindi and Marathi.
 */
export function revealTextBlocks(container, selector = '[data-reveal]', { delay = 0 } = {}) {
  return gsap.from(container.querySelectorAll(selector), {
    opacity: 0,
    y: 18,
    delay,
    stagger: motion.stagger,
    duration: motion.duration.slow,
    clearProps: 'opacity,transform',
  })
}

/** Count a statistic up to its value. Respects the final formatted text via `format`. */
export function countUp(el, to, { format = (n) => String(Math.round(n)), duration = 0.9 } = {}) {
  const state = { value: 0 }
  return gsap.to(state, {
    value: to,
    duration,
    ease: 'power2.out',
    onUpdate: () => {
      el.textContent = format(state.value)
    },
  })
}
