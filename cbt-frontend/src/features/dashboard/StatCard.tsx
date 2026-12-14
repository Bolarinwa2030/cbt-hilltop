import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'

export function StatCard({ label, value, to, emphasis }: { label: string; value: number | undefined; to: string; emphasis?: boolean }) {
  return (
    <Link to={to} className={cn('block rounded-xl border bg-white p-5 transition-colors hover:border-brand-200', emphasis ? 'border-accent-500/60 bg-accent-50' : 'border-line')}>
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-brand-900">{value ?? '–'}</p>
    </Link>
  )
}
