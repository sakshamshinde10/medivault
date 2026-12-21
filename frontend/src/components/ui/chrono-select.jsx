import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils/cn'

/*
 * Timezone-safe YYYY-MM-DD helpers.
 * All arithmetic uses plain { year, month, day } integers (month is 0-indexed)
 * so dates never shift by +/-1 day across IST, UTC, or DST boundaries.
 */
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDateValue(value) {
  if (!value) return null
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return { year: value.getFullYear(), month: value.getMonth(), day: value.getDate() }
  }
  const m = ISO_RE.exec(String(value).trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2]) - 1
  const day = Number(m[3])
  const check = new Date(year, month, day)
  if (check.getFullYear() !== year || check.getMonth() !== month || check.getDate() !== day) {
    return null
  }
  return { year, month, day }
}

function toIso(parts) {
  if (!parts) return ''
  const y = String(parts.year).padStart(4, '0')
  const m = String(parts.month + 1).padStart(2, '0')
  const d = String(parts.day).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function compareParts(a, b) {
  return toIso(a).localeCompare(toIso(b))
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate()
}

function clampDay(year, month, day) {
  return Math.min(day, daysInMonth(year, month))
}

function todayParts() {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() }
}

/**
 * ChronoSelect — MedPass's single reusable, timezone-safe date picker.
 * Supports controlled (`value` + `onChange`) and uncontrolled (`defaultValue`) usage,
 * direct year & month selection, leap-year handling, min/max bounds, clearable option,
 * localized Intl formatting (EN/HI/MR), full keyboard navigation, and mobile responsiveness.
 */
export function ChronoSelect({
  id,
  name,
  value,
  defaultValue = '',
  onChange,
  placeholder = 'Select date',
  min,
  max,
  fromYear = 1920,
  toYear,
  disabled = false,
  invalid = false,
  required = false,
  clearable = true,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-label': ariaLabel,
}) {
  const { i18n, t } = useTranslation('common')
  const lang = i18n.language || 'en'
  const currentYear = todayParts().year
  const maxYear = toYear ?? parseDateValue(max)?.year ?? currentYear + 10
  const minYear = Math.min(fromYear, parseDateValue(min)?.year ?? fromYear)

  const isControlled = value !== undefined
  const [internalValue, setInternalValue] = useState(defaultValue)
  const activeIso = isControlled ? (value ?? '') : internalValue
  const selected = useMemo(() => parseDateValue(activeIso), [activeIso])
  const minParts = useMemo(() => parseDateValue(min), [min])
  const maxParts = useMemo(() => parseDateValue(max), [max])

  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => {
    const base = selected ?? todayParts()
    return { year: base.year, month: base.month }
  })
  const [focusedIso, setFocusedIso] = useState(() => activeIso || toIso(todayParts()))
  const [alignRight, setAlignRight] = useState(false)

  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  // Keep view synchronized whenever the popover opens or external value updates.
  const openPopover = () => {
    if (disabled) return
    const anchor = selected ?? maxParts ?? todayParts()
    const baseYear = Math.min(Math.max(anchor.year, minYear), maxYear)
    setView({ year: baseYear, month: anchor.month })
    setFocusedIso(
      selected ? toIso(selected) : toIso({ year: baseYear, month: anchor.month, day: anchor.day }),
    )
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      setAlignRight(rect.left + 320 > window.innerWidth)
    }
    setOpen(true)
  }

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!containerRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const commit = (iso) => {
    if (!isControlled) setInternalValue(iso)
    onChange?.(iso)
  }

  const isDisabledDay = (parts) => {
    if (minParts && compareParts(parts, minParts) < 0) return true
    if (maxParts && compareParts(parts, maxParts) > 0) return true
    return false
  }

  const selectDate = (parts) => {
    if (isDisabledDay(parts)) return
    commit(toIso(parts))
    setOpen(false)
    triggerRef.current?.focus()
  }

  const years = useMemo(() => {
    const list = []
    for (let y = maxYear; y >= minYear; y -= 1) list.push(y)
    return list
  }, [minYear, maxYear])

  const monthNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(lang, { month: 'long' })
    return Array.from({ length: 12 }, (_, m) => fmt.format(new Date(2024, m, 1)))
  }, [lang])

  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(lang, { weekday: 'short' })
    // 2024-01-07 is a Sunday
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 7 + i)))
  }, [lang])

  const displayText = useMemo(() => {
    if (!selected) return null
    return new Intl.DateTimeFormat(lang, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(selected.year, selected.month, selected.day))
  }, [selected, lang])

  const grid = useMemo(() => {
    const firstWeekday = new Date(view.year, view.month, 1).getDay()
    const total = daysInMonth(view.year, view.month)
    const cells = []
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null)
    for (let d = 1; d <= total; d += 1) cells.push({ year: view.year, month: view.month, day: d })
    return cells
  }, [view])

  const shiftMonth = (delta) => {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1)
      const y = next.getFullYear()
      if (y < minYear || y > maxYear) return prev
      return { year: y, month: next.getMonth() }
    })
  }

  const handleYearChange = (e) => {
    const y = Number(e.target.value)
    setView((prev) => ({ year: y, month: prev.month }))
    if (selected) {
      const clamped = clampDay(y, selected.month, selected.day)
      setFocusedIso(toIso({ year: y, month: selected.month, day: clamped }))
    }
  }

  const handleMonthChange = (e) => {
    const m = Number(e.target.value)
    setView((prev) => ({ year: prev.year, month: m }))
    if (selected) {
      const clamped = clampDay(view.year, m, selected.day)
      setFocusedIso(toIso({ year: view.year, month: m, day: clamped }))
    }
  }

  const handleGridKeyDown = (e) => {
    const cur = parseDateValue(focusedIso) ?? { year: view.year, month: view.month, day: 1 }
    let delta
    if (e.key === 'ArrowLeft') delta = -1
    else if (e.key === 'ArrowRight') delta = 1
    else if (e.key === 'ArrowUp') delta = -7
    else if (e.key === 'ArrowDown') delta = 7
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      selectDate(cur)
      return
    } else return

    e.preventDefault()
    const moved = new Date(cur.year, cur.month, cur.day + delta)
    const nextParts = {
      year: moved.getFullYear(),
      month: moved.getMonth(),
      day: moved.getDate(),
    }
    if (nextParts.year < minYear || nextParts.year > maxYear) return
    setView({ year: nextParts.year, month: nextParts.month })
    setFocusedIso(toIso(nextParts))
  }

  const today = todayParts()
  const todayIso = toIso(today)
  const canPickToday = !isDisabledDay(today)

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {name && <input type="hidden" name={name} value={activeIso} />}
      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-describedby={
            [ariaDescribedBy, required && id && `${id}-required`].filter(Boolean).join(' ') ||
            undefined
          }
          onClick={() => (open ? setOpen(false) : openPopover())}
          className={cn(
            'flex h-11 w-full items-center gap-2.5 rounded-md border bg-surface px-3 text-left text-[15px] transition-colors md:h-10 md:text-sm',
            'focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-70',
            invalid ? 'border-conflict-fg' : 'border-line-strong hover:border-navy-700/50',
            clearable && activeIso && !disabled ? 'pr-9' : 'pr-3',
          )}
        >
          <Calendar className="size-4 shrink-0 text-teal-700" aria-hidden="true" />
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              displayText ? 'font-medium text-ink' : 'text-faint',
            )}
          >
            {displayText ?? placeholder}
          </span>
        </button>
        {required && id && (
          <span id={`${id}-required`} className="sr-only">
            {t('requiredField')}
          </span>
        )}

        {clearable && activeIso && !disabled && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation()
              commit('')
              triggerRef.current?.focus()
            }}
            className="absolute right-2 grid size-7 place-items-center rounded text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-modal="false"
          aria-label="Choose date"
          className={cn(
            'absolute z-50 mt-1.5 w-[min(19.5rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-surface p-3 shadow-pop',
            alignRight ? 'right-0' : 'left-0',
          )}
        >
          {/* Month / Year Navigation */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="grid size-8 shrink-0 place-items-center rounded-md border border-line text-ink hover:bg-subtle"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>

            <select
              aria-label="Select month"
              value={view.month}
              onChange={handleMonthChange}
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-1.5 text-small font-semibold text-navy-900 focus-visible:border-teal-600 focus-visible:outline-none"
            >
              {monthNames.map((label, idx) => (
                <option key={idx} value={idx}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Select year"
              value={view.year}
              onChange={handleYearChange}
              className="h-8 w-[4.75rem] shrink-0 rounded-md border border-line bg-surface px-1.5 text-figure text-small font-semibold text-navy-900 focus-visible:border-teal-600 focus-visible:outline-none"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="grid size-8 shrink-0 place-items-center rounded-md border border-line text-ink hover:bg-subtle"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mt-3 grid grid-cols-7 text-center text-[0.6875rem] font-semibold text-muted">
            {weekdays.map((wd, i) => (
              <span key={i} className="py-1">
                {wd}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div
            role="grid"
            aria-label={`${monthNames[view.month]} ${view.year}`}
            onKeyDown={handleGridKeyDown}
            className="mt-0.5 grid grid-cols-7 gap-0.5"
          >
            {grid.map((cell, idx) => {
              if (!cell) return <span key={`e-${idx}`} />
              const cellIso = toIso(cell)
              const isSelected = cellIso === activeIso
              const isToday = cellIso === todayIso
              const isFocused = cellIso === focusedIso
              const cellDisabled = isDisabledDay(cell)
              return (
                <button
                  key={cellIso}
                  type="button"
                  disabled={cellDisabled}
                  tabIndex={isFocused ? 0 : -1}
                  aria-label={cellIso}
                  aria-selected={isSelected}
                  onClick={() => selectDate(cell)}
                  onFocus={() => setFocusedIso(cellIso)}
                  className={cn(
                    'grid h-9 w-full place-items-center rounded-md text-figure text-small transition-colors',
                    'focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none',
                    isSelected
                      ? 'bg-teal-600 font-bold text-white hover:bg-teal-700'
                      : isToday
                        ? 'border border-teal-600/50 bg-teal-50 font-bold text-teal-900 hover:bg-teal-100'
                        : 'text-ink hover:bg-subtle',
                    cellDisabled && 'cursor-not-allowed opacity-35 hover:bg-transparent',
                  )}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {/* Footer shortcuts */}
          <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-caption">
            <button
              type="button"
              disabled={!canPickToday}
              onClick={() => selectDate(today)}
              className="rounded px-2 py-1 font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-40"
            >
              Today
            </button>
            {clearable && activeIso && (
              <button
                type="button"
                onClick={() => {
                  commit('')
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
                className="rounded px-2 py-1 font-semibold text-muted hover:bg-subtle hover:text-ink"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
