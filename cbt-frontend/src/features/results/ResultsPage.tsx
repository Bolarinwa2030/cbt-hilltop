import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { examsApi } from '@/api/exams'
import { DataTable } from '@/components/ui/DataTable'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatDateTime } from '@/lib/date'
import { ExamStatusBadge } from '../exams/ExamStatusBadge'

/** Every approved exam, newest first. Open it to see how the class did. */
export function ResultsPage() {
  const { user } = useAuth()
  const base = user?.role === 'admin' ? '/admin' : '/teacher'
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['exams', { results: true }], queryFn: () => examsApi.list({ status: 'approved', pageSize: 100 }) })
  const rows = data?.items.slice().sort((a, b) => b.startsAt.localeCompare(a.startsAt))

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={user?.role === 'admin' ? 'Results and analytics' : 'Results'}
        description={user?.role === 'admin' ? 'Pick an exam to see scores, spread and question-by-question results, then finalize them.' : 'Pick one of your exams to see how each student did.'}
      />
      <DataTable
        caption="Exams with results"
        rows={rows}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(e) => e.id}
        empty={<EmptyState title="No results yet" description="Results appear here once an approved exam has opened and students start submitting." />}
        columns={[
          { header: 'Exam', cell: (e) => (<div><Link to={`${base}/results/${e.id}`} className="font-medium text-brand-900 hover:underline">{e.title}</Link>{user?.role === 'admin' && <div className="text-xs text-muted">{e.ownerName}</div>}</div>) },
          { header: 'Subject and class', cell: (e) => <span>{e.subjectName} <span className="text-muted">· {e.className}</span></span> },
          { header: 'Opened', cell: (e) => formatDateTime(e.startsAt), className: 'whitespace-nowrap' },
          { header: 'Status', cell: (e) => (<span className="flex flex-wrap gap-1.5"><ExamStatusBadge exam={e} />{e.resultsFinalized && <Badge tone="brand">Finalized</Badge>}</span>) },
        ]}
      />
    </div>
  )
}
