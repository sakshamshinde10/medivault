import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils/cn'

/** Transparent MedPass symbol-only mark (collapsed sidebars, icons). */
export function LogoMark({ className }) {
  return (
    <img
      src="/images/medpass-icon.png"
      alt="MedPass"
      className={cn('h-8 w-auto shrink-0 object-contain', className)}
    />
  )
}

/**
 * MedPass primary brand mark using the transparent symbol + bold wordmark.
 *   tone="dark"  -> for light surfaces (deep navy "Med" + teal "Pass")
 *   tone="light" -> for dark surfaces  (crisp white "Med" + bright teal "Pass")
 */
export function Logo({ to = '/', className, tone = 'dark' }) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex min-h-10 items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none',
        className,
      )}
      aria-label="MedPass"
    >
      <img
        src="/images/medpass-icon.png"
        alt=""
        aria-hidden="true"
        className="h-7 w-auto shrink-0 object-contain sm:h-8"
      />
      <span
        className={cn(
          'text-[19px] leading-none font-extrabold tracking-[-0.03em] sm:text-[21px]',
          tone === 'light' ? 'text-white' : 'text-navy-900',
        )}
      >
        Med<span className={tone === 'light' ? 'text-teal-300' : 'text-teal-700'}>Pass</span>
      </span>
    </Link>
  )
}
