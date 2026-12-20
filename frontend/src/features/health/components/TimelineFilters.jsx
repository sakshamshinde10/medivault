import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ChronoSelect } from '@/components/ui/chrono-select'
import { Input, Label } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'
import {
  DEFAULT_FILTERS,
  RANGE_OPTIONS,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
  isFiltered,
} from '../timelineFilters'

function Chips({ label, options, value, onChange, prefix }) {
  const { t } = useTranslation('timeline')
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={cn(
            'min-h-9 rounded-full border px-3 text-small font-semibold transition-colors duration-150',
            'focus-visible:ring-4 focus-visible:ring-teal-600/20 focus-visible:outline-none',
            value === o
              ? 'border-navy-900 bg-navy-900 text-white'
              : 'border-line bg-surface text-body hover:border-line-strong hover:bg-subtle',
          )}
        >
          {t(`${prefix}.${o}`)}
        </button>
      ))}
    </div>
  )
}

/** Type, status, date and search. All are live: the grid updates as you change them. */
export function TimelineFilters({ filters, onChange, shown, total }) {
  const { t } = useTranslation('timeline')
  const set = (patch) => onChange({ ...filters, ...patch })
  const active = isFiltered(filters)

  return (
    <section
      aria-label={t('filters.title')}
      className="rounded-xl border border-line bg-surface p-4 shadow-card md:p-5"
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="relative">
          <Label htmlFor="timeline-search" className="sr-only">
            {t('filters.searchLabel')}
          </Label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <Input
            id="timeline-search"
            type="search"
            value={filters.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder={t('filters.searchPlaceholder')}
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-small font-semibold text-muted">
            {t('filters.date')}
            <select
              value={filters.range}
              onChange={(e) => set({ range: e.target.value })}
              className="h-11 rounded-md border border-line-strong bg-surface px-3 text-[15px] font-normal text-ink focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none md:h-10 md:text-sm"
            >
              {RANGE_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {t(`filters.range.${o}`)}
                </option>
              ))}
            </select>
          </label>
          {active && (
            <Button variant="ghost" size="sm" onClick={() => onChange({ ...DEFAULT_FILTERS })}>
              <X aria-hidden="true" />
              {t('filters.clear')}
            </Button>
          )}
        </div>
      </div>

      {filters.range === 'custom' && (
        <div className="mt-3 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="timeline-from">{t('filters.from')}</Label>
            <ChronoSelect
              id="timeline-from"
              value={filters.from}
              max={filters.to || undefined}
              placeholder={t('filters.from')}
              onChange={(from) => set({ from })}
            />
          </div>
          <div>
            <Label htmlFor="timeline-to">{t('filters.to')}</Label>
            <ChronoSelect
              id="timeline-to"
              value={filters.to}
              min={filters.from || undefined}
              placeholder={t('filters.to')}
              onChange={(to) => set({ to })}
            />
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-start gap-x-8 gap-y-3 border-t border-line pt-4">
        <Chips
          label={t('filters.type')}
          options={TYPE_OPTIONS}
          value={filters.type}
          onChange={(type) => set({ type })}
          prefix="filters.types"
        />
        <Chips
          label={t('filters.status')}
          options={STATUS_OPTIONS}
          value={filters.status}
          onChange={(status) => set({ status })}
          prefix="filters.statuses"
        />
      </div>
      <p role="status" className="mt-3 text-small text-muted">
        {t('filters.count', { shown, total })}
      </p>
    </section>
  )
}
