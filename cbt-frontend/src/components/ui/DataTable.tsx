import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from './Button'

// The actions column stays pinned to the right edge, so Edit and Delete are reachable on a phone while the other columns scroll.
const STICKY_HEAD = 'sticky right-0 bg-canvas shadow-[-8px_0_8px_-8px_rgba(7,29,58,0.15)]'
const STICKY_CELL = 'sticky right-0 bg-white shadow-[-8px_0_8px_-8px_rgba(7,29,58,0.15)] group-hover:bg-brand-50'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  className?: string
  /** Visually hidden header, for action columns. */
  srOnlyHeader?: boolean
}

interface DataTableProps<T> {
  caption: string
  columns: Column<T>[]
  rows: T[] | undefined
  getKey: (row: T) => string
  isLoading?: boolean
  error?: Error | null
  onRetry?: () => void
  empty: ReactNode
}

export function DataTable<T>({ caption, columns, rows, getKey, isLoading, error, onRetry, empty }: DataTableProps<T>) {
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-line bg-white p-8 text-center">
        <p className="font-semibold text-brand-900">We couldn’t load this list</p>
        <p className="mt-1 text-sm text-muted">{error.message}</p>
        {onRetry && <Button variant="secondary" className="mt-4" onClick={onRetry}>Try again</Button>}
      </div>
    )
  }
  if (!isLoading && rows?.length === 0) return <div className="rounded-xl border border-line bg-white">{empty}</div>

  return (
    // "relative" keeps the visually-hidden header text inside this scroll box; without it the page itself scrolls sideways on phones.
    // The region is focusable so keyboard users can scroll a table that is wider than the screen.
    <div role="region" aria-label={`${caption} table`} tabIndex={0} className="relative overflow-x-auto rounded-xl border border-line bg-white">
      <table className="w-full min-w-[40rem] text-left text-sm" aria-busy={isLoading || undefined}>
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line bg-canvas text-xs font-semibold text-muted">
          <tr>
            {columns.map((c) => (
              <th key={c.header} scope="col" className={cn('px-4 py-3', c.className, c.srOnlyHeader && STICKY_HEAD)}>
                {c.srOnlyHeader ? <span className="sr-only">{c.header}</span> : c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {isLoading
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i} aria-hidden="true">
                  {columns.map((c) => (
                    <td key={c.header} className="px-4 py-3.5"><div className="h-4 animate-pulse rounded bg-brand-100" /></td>
                  ))}
                </tr>
              ))
            : rows?.map((row) => (
                <tr key={getKey(row)} className="group hover:bg-brand-50/50">
                  {columns.map((c) => (
                    <td key={c.header} className={cn('px-4 py-3', c.className, c.srOnlyHeader && STICKY_CELL)}>{c.cell(row)}</td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  )
}
