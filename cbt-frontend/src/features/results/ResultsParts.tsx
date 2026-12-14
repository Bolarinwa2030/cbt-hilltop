import { Badge } from '@/components/ui/misc'
import type { LiveProgress, ResultsSummary } from '@/types/domain'

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-brand-900">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  )
}

export function SummaryCards({ summary, passMark }: { summary: ResultsSummary; passMark: number }) {
  const none = summary.submitted === 0
  return (
    <dl aria-label="Summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <Stat label="Submitted" value={`${summary.submitted}`} hint={`of ${summary.eligible} students`} />
      <Stat label="Average" value={none ? '–' : `${summary.average}%`} />
      <Stat label="Highest" value={none ? '–' : `${summary.highest}%`} />
      <Stat label="Lowest" value={none ? '–' : `${summary.lowest}%`} />
      <Stat label="Pass rate" value={none ? '–' : `${summary.passRate}%`} hint={`Pass mark ${passMark}%`} />
    </dl>
  )
}

/** Bars with the number written beside each, so the chart is readable without seeing it. */
export function DistributionChart({ distribution }: { distribution: ResultsSummary['distribution'] }) {
  const max = Math.max(1, ...distribution.map((d) => d.count))
  return (
    <figure className="rounded-xl border border-line bg-white p-5">
      <figcaption className="mb-4 text-sm font-bold text-brand-900">How scores are spread</figcaption>
      <ul className="space-y-2">
        {distribution.map((d) => (
          <li key={d.band} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
            <span className="text-muted">{d.band}%</span>
            <span className="h-5 rounded bg-canvas" aria-hidden="true"><span className="block h-full rounded bg-brand-600" style={{ width: `${(d.count / max) * 100}%` }} /></span>
            <span className="text-right font-semibold tabular-nums">{d.count}<span className="sr-only"> students</span></span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

export function LiveProgressPanel({ progress }: { progress?: LiveProgress }) {
  return (
    <section aria-label="Live progress" className="rounded-xl border border-accent-500/40 bg-accent-50 p-5">
      <div className="flex items-center gap-2"><Badge tone="success">Open now</Badge><p className="text-sm text-muted">This updates every few seconds while the exam is open.</p></div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
        <div><dt className="text-xs font-semibold text-muted">Not started</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{progress?.notStarted ?? '–'}</dd></div>
        <div><dt className="text-xs font-semibold text-muted">Writing now</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{progress?.inProgress ?? '–'}</dd></div>
        <div><dt className="text-xs font-semibold text-muted">Submitted</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{progress?.submitted ?? '–'}</dd></div>
      </dl>
    </section>
  )
}
