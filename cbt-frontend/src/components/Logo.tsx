import { cn } from '@/lib/cn'

/**
 * Placeholder monogram. To use the school's real logo, replace the <svg>
 * with <img src="/logo.png" alt="" /> and drop the file in /public.
 */
export function Logo({ subtitle, inverted = false, className }: { subtitle?: string; inverted?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
     <img src="/logo.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
      <div className="leading-tight">
        <div className={cn('text-base font-bold tracking-tight', inverted ? 'text-white' : 'text-brand-900')}>
          Hilltop <span className={inverted ? 'text-accent-500' : 'text-accent-600'}>Academy</span>
        </div>
        {subtitle && <div className={cn('text-xs', inverted ? 'text-brand-200' : 'text-muted')}>{subtitle}</div>}
      </div>
    </div>
  )
}
