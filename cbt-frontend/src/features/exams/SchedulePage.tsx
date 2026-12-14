import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { examsApi } from '@/api/exams'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { formatDateTime } from '@/lib/date'
import type { Exam } from '@/types/domain'
import { ExamStatusBadge } from './ExamStatusBadge'

function Group({ title, exams, isLoading }: { title: string; exams: Exam[]; isLoading: boolean }) {
  return (
    <section className="mb-8" aria-labelledby={`g-${title}`}>
      <h2 id={`g-${title}`} className="mb-3 text-base font-bold text-brand-900">{title}</h2>
      <DataTable
        caption={title}
        rows={exams}
        isLoading={isLoading}
        getKey={(e) => e.id}
        empty={<EmptyState title={`No ${title.toLowerCase()} exams`} />}
        columns={[
          { header: 'Opens', cell: (e) => formatDateTime(e.startsAt), className: 'whitespace-nowrap' },
          { header: 'Closes', cell: (e) => formatDateTime(e.endsAt), className: 'whitespace-nowrap' },
          { header: 'Exam', cell: (e) => <Link to={`/admin/exams/${e.id}`} className="font-medium text-brand-900 hover:underline">{e.title}</Link> },
          { header: 'Class', cell: (e) => e.className },
          { header: 'Duration', cell: (e) => `${e.durationMinutes} min`, className: 'tabular-nums' },
          { header: 'Status', cell: (e) => <ExamStatusBadge exam={e} /> },
        ]}
      />
    </section>
  )
}

export function SchedulePage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['exams', { schedule: true }], queryFn: () => examsApi.list({ status: 'approved', pageSize: 100 }) })
  const items = data?.items ?? []
  const byStart = (a: Exam, b: Exam) => a.startsAt.localeCompare(b.startsAt)
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Exam schedule" description="Approved exams by when students can take them." />
      {error ? <div role="alert" className="rounded-xl border border-line bg-white p-8 text-center">We couldn’t load the schedule. Refresh the page to try again.</div> : (
        <>
          <Group title="Open now" isLoading={isLoading} exams={items.filter((e) => e.phase === 'open').sort(byStart)} />
          <Group title="Upcoming" isLoading={isLoading} exams={items.filter((e) => e.phase === 'upcoming').sort(byStart)} />
          <Group title="Past" isLoading={isLoading} exams={items.filter((e) => e.phase === 'closed').sort((a, b) => byStart(b, a))} />
        </>
      )}
    </div>
  )
}
