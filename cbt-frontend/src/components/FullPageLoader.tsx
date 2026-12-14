export function FullPageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <div className="flex items-center gap-3 text-muted">
        <span className="size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-900" aria-hidden="true" />
        <span>{label}…</span>
      </div>
    </div>
  )
}
