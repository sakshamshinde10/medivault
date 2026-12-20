import { cn } from '@/lib/utils/cn'

export function Card({ className, ...props }) {
  return (
    <div
      className={cn('rounded-xl border border-line bg-surface shadow-card', className)}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-0 md:p-6 md:pb-0', className)} {...props} />
}

export function CardTitle({ as: Tag = 'h3', className, ...props }) {
  return <Tag className={cn('text-h4', className)} {...props} />
}

export function CardDescription({ className, ...props }) {
  return <p className={cn('text-small text-muted', className)} {...props} />
}

export function CardContent({ className, ...props }) {
  return <div className={cn('p-5 md:p-6', className)} {...props} />
}
