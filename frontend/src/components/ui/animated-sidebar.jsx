import { useEffect, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils/cn'
import { SidebarContext, useAnimatedSidebar } from './animated-sidebar-context'

const STORAGE_KEY = 'mv.sidebarCollapsed'

/**
 * Shared animated collapsible sidebar provider for both Patient and Doctor dashboards.
 * Persists collapsed state locally and respects prefers-reduced-motion.
 */
export function AnimatedSidebarProvider({ children }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(collapsed))
    } catch {
      /* ignore storage errors */
    }
  }, [collapsed])

  const toggle = () => setCollapsed((prev) => !prev)

  return (
    <SidebarContext.Provider value={{ collapsed, setCollapsed, toggle }}>
      {children}
    </SidebarContext.Provider>
  )
}

/**
 * Renders an accessible list of real React Router navigation links with active URL highlighting,
 * smooth label fade/collapse transitions, and tooltip titles when collapsed.
 */
export function AnimatedSidebarNav({ items, label, translate, onNavigate, showLabels = true }) {
  return (
    <nav aria-label={label} className="flex flex-col gap-1">
      {items.map(({ to, key, icon: Icon, end }) => {
        const text = translate ? translate(key) : key
        return (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={!showLabels ? text : undefined}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group relative flex min-h-11 items-center rounded-lg text-sm font-semibold transition-all duration-200 md:min-h-10',
                'focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 focus-visible:outline-none',
                showLabels ? 'gap-3 px-3' : 'justify-center px-0',
                isActive
                  ? 'bg-teal-50 text-teal-800 shadow-xs ring-1 ring-teal-600/20'
                  : 'text-body hover:bg-subtle hover:text-navy-900',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-teal-600"
                  />
                )}
                <Icon
                  className={cn(
                    'size-[18px] shrink-0 transition-transform duration-200',
                    isActive ? 'text-teal-700' : 'text-muted group-hover:text-navy-900',
                  )}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    'truncate whitespace-nowrap transition-all duration-200',
                    showLabels
                      ? 'w-auto opacity-100'
                      : 'pointer-events-none sr-only w-0 overflow-hidden opacity-0',
                  )}
                >
                  {text}
                </span>
              </>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}

/**
 * Responsive collapsible sidebar rail:
 *   - Desktop (lg+): smoothly animates between 16rem (expanded) and 4.75rem (collapsed)
 *   - Tablet  (md):  automatically displays a compact 4.75rem icon rail with tooltips
 *   - Mobile (<md):  hidden (uses AnimatedSidebarDrawer off-canvas drawer)
 */
export function AnimatedSidebarRail({ logo, collapsedLogo, items, label, translate, footer }) {
  const { collapsed, toggle } = useAnimatedSidebar()

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface shadow-xs md:flex md:w-[4.75rem] print:hidden',
        'transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        collapsed ? 'lg:w-[4.75rem]' : 'lg:w-[var(--mv-sidebar-w)]',
      )}
    >
      {/* Header / Brand */}
      <div
        className={cn(
          'flex h-[var(--mv-topbar-h)] shrink-0 items-center justify-center border-b border-line/70 px-2 transition-all duration-200',
          !collapsed && 'lg:justify-between lg:px-4',
        )}
      >
        <div className="min-w-0 overflow-hidden">
          <span className={cn(collapsed ? 'block' : 'block lg:hidden')}>{collapsedLogo}</span>
          {!collapsed && <span className="hidden lg:block">{logo}</span>}
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={toggle}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden size-8 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-navy-900 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none lg:grid"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-x-hidden overflow-y-auto px-2.5 py-4 lg:px-3">
        <div className={cn(collapsed ? 'block' : 'block lg:hidden')}>
          <AnimatedSidebarNav
            items={items}
            label={label}
            translate={translate}
            showLabels={false}
          />
        </div>
        {!collapsed && (
          <div className="hidden lg:block">
            <AnimatedSidebarNav
              items={items}
              label={label}
              translate={translate}
              showLabels
            />
          </div>
        )}
      </div>

      {/* Bottom Expand Button / Optional Footer (Desktop toggle) */}
      <div className="hidden shrink-0 border-t border-line/70 p-3 lg:block">
        {collapsed ? (
          <button
            type="button"
            onClick={toggle}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="mx-auto grid size-10 place-items-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-navy-900 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </button>
        ) : (
          footer || (
            <button
              type="button"
              onClick={toggle}
              className="flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-caption font-semibold text-muted transition-colors hover:bg-subtle hover:text-navy-900"
            >
              <PanelLeftClose className="size-3.5 shrink-0" aria-hidden="true" />
              Collapse navigation
            </button>
          )
        )}
      </div>
    </aside>
  )
}

/** Accessible mobile drawer used inside both Patient & Doctor shells below 1024px. */
export function AnimatedSidebarDrawer({
  open,
  onOpenChange,
  logo,
  items,
  label,
  closeLabel,
  translate,
}) {
  const { pathname } = useLocation()
  useEffect(() => {
    onOpenChange(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="mv-overlay fixed inset-0 z-40 bg-navy-950/40 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="mv-drawer fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-surface shadow-pop"
        >
          <div className="flex h-[var(--mv-topbar-h)] items-center justify-between border-b border-line/70 px-4">
            <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
            {logo}
            <DialogPrimitive.Close
              aria-label={closeLabel}
              className="grid size-10 place-items-center rounded-md text-muted hover:bg-subtle hover:text-navy-900 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
            >
              <X className="size-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <AnimatedSidebarNav
              items={items}
              label={label}
              translate={translate}
              showLabels
              onNavigate={() => onOpenChange(false)}
            />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
