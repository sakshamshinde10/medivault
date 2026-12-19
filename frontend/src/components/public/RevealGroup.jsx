import { useRef } from 'react'
import { staggerRevealOnScroll } from '@/lib/animations/scrollAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'

/** Reveals every `[data-item]` inside it, staggered, as it scrolls into view. */
export function RevealGroup({ as: Tag = 'div', className, children, ...props }) {
  const ref = useRef(null)
  useGsapContext(ref, () => staggerRevealOnScroll(ref.current, '[data-item]'), [])
  return (
    <Tag ref={ref} className={className} {...props}>
      {children}
    </Tag>
  )
}
