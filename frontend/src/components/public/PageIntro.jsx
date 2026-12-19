import { useRef } from 'react'
import { revealTextBlocks } from '@/lib/animations/textAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'

/** Opening block shared by the inner public pages. */
export function PageIntro({ eyebrow, title, intro }) {
  const ref = useRef(null)
  useGsapContext(ref, () => revealTextBlocks(ref.current), [])
  return (
    <section ref={ref} className="border-b border-line bg-surface">
      <div className="container-page section-y !pb-12 md:!pb-16">
        {eyebrow && (
          <p data-reveal className="text-eyebrow">
            {eyebrow}
          </p>
        )}
        <h1 data-reveal className="mt-3 max-w-3xl text-h1">
          {title}
        </h1>
        <p data-reveal className="mt-4 measure text-body-lg text-muted">
          {intro}
        </p>
      </div>
    </section>
  )
}
