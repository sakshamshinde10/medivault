import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils/cn'

/**
 * Navigation15 — MedPass's traveling-underline top navigation bar.
 * Inspired by React Bits Pro Navigation 15, wired natively to React Router URLs.
 * Automatically tracks the active route (and hover preview) with a smooth sliding underline,
 * handles resizes via ResizeObserver, and respects prefers-reduced-motion.
 */
export function Navigation15({ links, ariaLabel, translate, className }) {
  const { pathname } = useLocation()
  const navRef = useRef(null)
  const itemRefs = useRef(new Map())
  const [hoveredTo, setHoveredTo] = useState(null)
  const [indicator, setIndicator] = useState({ left: 0, width: 0, visible: false })

  const activeLink = links.find((l) =>
    l.end ? pathname === l.to : pathname === l.to || pathname.startsWith(`${l.to}/`),
  )
  const targetTo = hoveredTo ?? activeLink?.to ?? null

  const updateIndicator = useCallback(() => {
    const container = navRef.current
    const el = targetTo ? itemRefs.current.get(targetTo) : null
    if (!container || !el) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }
    const cRect = container.getBoundingClientRect()
    const eRect = el.getBoundingClientRect()
    setIndicator({
      left: eRect.left - cRect.left,
      width: eRect.width,
      visible: true,
    })
  }, [targetTo])

  useLayoutEffect(() => {
    updateIndicator()
  }, [updateIndicator, pathname])

  useEffect(() => {
    const container = navRef.current
    if (!container || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(updateIndicator)
    ro.observe(container)
    window.addEventListener('resize', updateIndicator, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateIndicator)
    }
  }, [updateIndicator])

  return (
    <nav
      ref={navRef}
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredTo(null)}
      className={cn('relative flex items-center gap-1', className)}
    >
      {/* Sliding Teal Underline Indicator */}
      <span
        aria-hidden="true"
        style={{
          transform: `translateX(${indicator.left}px)`,
          width: `${indicator.width}px`,
        }}
        className={cn(
          'pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-teal-600',
          'transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
          indicator.visible ? 'opacity-100' : 'opacity-0',
        )}
      />

      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.end}
          ref={(node) => {
            if (node) itemRefs.current.set(link.to, node)
            else itemRefs.current.delete(link.to)
          }}
          onMouseEnter={() => setHoveredTo(link.to)}
          onFocus={() => setHoveredTo(link.to)}
          onBlur={() => setHoveredTo(null)}
          className={({ isActive }) =>
            cn(
              'relative inline-flex h-10 items-center rounded-md px-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-200',
              'focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none',
              isActive ? 'text-navy-900' : 'text-body hover:text-navy-900',
            )
          }
        >
          {translate ? translate(link.key) : link.label ?? link.key}
        </NavLink>
      ))}
    </nav>
  )
}
