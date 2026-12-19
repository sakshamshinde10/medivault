import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils/cn'

export function LogoMark({ className }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn('size-8 shrink-0', className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#0C2540" />
      <path
        d="M16 6.5 24 9.5v6.2c0 4.6-3.2 8.2-8 9.8-4.8-1.6-8-5.2-8-9.8V9.5l8-3Z"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M16 12.5v7M12.5 16h7" stroke="#2DD4BF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ to = '/', className, tone = 'dark' }) {
  return (
    <Link
      to={to}
      className={cn('inline-flex min-h-11 items-center gap-2.5 rounded-md', className)}
      aria-label="MediVault"
    >
      <LogoMark />
      <span
        className={cn(
          'text-[18px] font-extrabold tracking-[-0.03em]',
          tone === 'dark' ? 'text-ink' : 'text-white',
        )}
      >
        MediVault
      </span>
    </Link>
  )
}
