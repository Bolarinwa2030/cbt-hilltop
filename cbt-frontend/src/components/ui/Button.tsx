import { Loader2, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-900 text-white hover:bg-brand-800',
  secondary: 'border border-line bg-white text-brand-900 hover:bg-brand-50',
  danger: 'bg-danger-600 text-white hover:brightness-95',
  ghost: 'text-brand-700 hover:bg-brand-50',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  loading?: boolean
}

export function Button({ variant = 'primary', size = 'md', loading, disabled, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5 text-sm',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

/** Icon-only button. The label is required so screen readers know what it does. */
export function IconButton({ label, icon: Icon, tone = 'default', ...rest }: { label: string; icon: LucideIcon; tone?: 'default' | 'danger' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('grid size-9 place-items-center rounded-lg', tone === 'danger' ? 'text-danger-600 hover:bg-danger-50' : 'text-brand-700 hover:bg-brand-50')}
      {...rest}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  )
}
