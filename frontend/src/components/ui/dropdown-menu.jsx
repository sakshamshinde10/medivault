import * as MenuPrimitive from '@radix-ui/react-dropdown-menu'
import { cn } from '@/lib/utils/cn'

/** Non-modal by default so opening language/account menus never locks body scroll or shifts layout. */
export function DropdownMenu({ modal = false, ...props }) {
  return <MenuPrimitive.Root modal={modal} {...props} />
}
export const DropdownMenuTrigger = MenuPrimitive.Trigger

export function DropdownMenuContent({ className, sideOffset = 8, align = 'end', ...props }) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          'mv-menu z-50 min-w-44 rounded-md border border-line bg-surface p-1.5 shadow-pop',
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  )
}

export function DropdownMenuItem({ className, ...props }) {
  return (
    <MenuPrimitive.Item
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-3 text-body text-sm font-medium outline-none select-none md:min-h-9',
        'data-[highlighted]:bg-subtle data-[highlighted]:text-ink',
        className,
      )}
      {...props}
    />
  )
}

export function DropdownMenuLabel({ className, ...props }) {
  return (
    <MenuPrimitive.Label
      className={cn('px-3 py-1.5 text-caption font-semibold text-muted', className)}
      {...props}
    />
  )
}

export const DropdownMenuSeparator = ({ className, ...props }) => (
  <MenuPrimitive.Separator className={cn('my-1.5 h-px bg-line', className)} {...props} />
)
