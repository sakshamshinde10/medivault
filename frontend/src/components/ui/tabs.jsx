import { useId, useRef } from 'react'
import { cn } from '@/lib/utils/cn'

/**
 * Accessible tabs: roving tabindex, arrow keys, Home/End. Controlled by the parent.
 * `tabs` is [{ id, label, icon? }]; render the panel for the active id yourself with <TabPanel>.
 */
export function Tabs({ tabs, value, onChange, label, className }) {
  const base = useId()
  const refs = useRef([])

  const onKeyDown = (event, index) => {
    const last = tabs.length - 1
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null
    if (next === null) return
    event.preventDefault()
    onChange(tabs[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('flex gap-1 overflow-x-auto border-b border-line', className)}
    >
      {tabs.map(({ id, label: text, icon: Icon }, index) => {
        const selected = id === value
        return (
          <button
            key={id}
            ref={(el) => (refs.current[index] = el)}
            id={`${base}-${id}-tab`}
            role="tab"
            type="button"
            aria-selected={selected}
            aria-controls={`${base}-${id}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cn(
              'relative -mb-px flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-semibold whitespace-nowrap transition-colors',
              selected
                ? 'border-teal-600 text-teal-800'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {Icon && <Icon className="size-4" aria-hidden="true" />}
            {text}
          </button>
        )
      })}
    </div>
  )
}

/** Pair with <Tabs>; pass the same `base` is not needed, panels are labelled by the tab text. */
export function TabPanel({ label, children, className }) {
  return (
    <div
      role="tabpanel"
      aria-label={label}
      tabIndex={0}
      className={cn('pt-6 outline-none', className)}
    >
      {children}
    </div>
  )
}
