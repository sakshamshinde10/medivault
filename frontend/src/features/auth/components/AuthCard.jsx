import { cn } from '@/lib/utils/cn'

export const authInputClass =
  'h-[46px] rounded-[11px] border-slate-300 bg-white px-3.5 text-base text-slate-900 md:h-[46px] md:text-sm'

export const authSubmitClass =
  'h-12 w-full rounded-[11px] bg-[#0F766E] font-semibold text-white hover:bg-teal-800'

export function AuthCard({ title, description, wide = false, children }) {
  return (
    <section
      aria-labelledby="auth-card-title"
      className={cn('auth-card mv-auth-card-in', wide && 'auth-card-wide')}
    >
      <header className="mb-6">
        <h1
          id="auth-card-title"
          className="text-[30px] leading-[1.15] font-extrabold tracking-[-0.035em] text-[#0F172A]"
        >
          {title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
      </header>
      {children}
    </section>
  )
}
