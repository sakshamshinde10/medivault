import { gsap, motion, prefersReducedMotion } from './gsapConfig'

/** Small confirmation pulse (copy link, QR generated). */
export function confirmPulse(el) {
  if (!el || prefersReducedMotion()) return null
  return gsap.fromTo(
    el,
    { scale: 0.97 },
    {
      scale: 1,
      duration: motion.duration.micro * 1.5,
      ease: 'power2.out',
      clearProps: 'transform',
    },
  )
}

/** Fade new content in place (e.g. swapping a skeleton for data). */
export function fadeSwap(el) {
  if (!el || prefersReducedMotion()) return null
  return gsap.from(el, { opacity: 0, duration: motion.duration.micro * 1.5, clearProps: 'opacity' })
}

/** Controlled hover lift for surfaces that GSAP, not CSS, must drive. Returns a cleanup function. */
export function attachHoverLift(el, { y = -2 } = {}) {
  if (!el || prefersReducedMotion()) return () => {}
  const enter = () => gsap.to(el, { y, duration: motion.duration.micro, overwrite: 'auto' })
  const leave = () => gsap.to(el, { y: 0, duration: motion.duration.micro, overwrite: 'auto' })
  el.addEventListener('pointerenter', enter)
  el.addEventListener('pointerleave', leave)
  return () => {
    el.removeEventListener('pointerenter', enter)
    el.removeEventListener('pointerleave', leave)
  }
}
