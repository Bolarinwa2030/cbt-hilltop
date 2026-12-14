import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { examsApi } from '@/api/exams'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { formatDateTime } from '@/lib/date'

export function ApprovalsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['exams', { approvals: true }],
    queryFn: () => examsApi.list({ status: 'pending_approval', pageSize: 100 }),
  })
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Approvals" description="Exams teachers have sent for approval. Students only see an exam after you approve it." />
      <DataTable
        caption="Exams waiting for approval"
        rows={data?.items}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(e) => e.id}
        empty={<EmptyState title="Nothing is waiting for approval" description="When a teacher sends an exam, it shows up here." />}
        columns={[
          { header: 'Exam', cell: (e) => <span className="font-medium">{e.title}</span> },
          { header: 'Teacher', cell: (e) => e.ownerName },
          { header: 'Subject and class', cell: (e) => <span>{e.subjectName} <span className="text-muted">· {e.className}</span></span> },
          { header: 'Questions', cell: (e) => e.questionCount, className: 'tabular-nums' },
          { header: 'Opens', cell: (e) => formatDateTime(e.startsAt), className: 'whitespace-nowrap' },
          { header: 'Review', srOnlyHeader: true, className: 'w-24 text-right', cell: (e) => <Link to={`/admin/exams/${e.id}`} aria-label={`Review ${e.title}`} className="font-semibold text-brand-700 underline">Review</Link> },
        ]}
      />
    </div>
  )
}
