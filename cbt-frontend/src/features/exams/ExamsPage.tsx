import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { examsApi } from '@/api/exams'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { inputClass } from '@/components/ui/Field'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { useListParams, useSearchBox } from '@/hooks/useListParams'
import { formatDateTime } from '@/lib/date'
import type { ExamStatus } from '@/types/domain'
import { ExamStatusBadge } from './ExamStatusBadge'

const PAGE_SIZE = 10
const statuses: [ExamStatus | '', string][] = [['', 'Any status'], ['draft', 'Draft'], ['pending_approval', 'Awaiting approval'], ['rejected', 'Needs changes'], ['approved', 'Approved']]

export function ExamsPage() {
  const { user } = useAuth()
  const isTeacher = user?.role === 'teacher'
  const base = isTeacher ? '/teacher' : '/admin'
  const { params, update, setParams } = useListParams()
  const page = Number(params.get('page')) || 1
  const search = params.get('search') ?? ''
  const status = (params.get('status') ?? '') as ExamStatus | ''

  const [searchInput, setSearchInput] = useSearchBox(search, update)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['exams', { page, search, status }],
    queryFn: () => examsApi.list({ page, pageSize: PAGE_SIZE, search, status: status || undefined }),
    placeholderData: keepPreviousData,
  })
  const filtered = !!(search || status)

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={isTeacher ? 'My exams' : 'Exams'}
        description={isTeacher ? 'Build an exam, send it for approval, and see where each one stands.' : 'Every exam across the school.'}
        actions={isTeacher && <Link to="/teacher/exams/new" className="inline-flex items-center gap-2 rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"><Plus className="size-4" aria-hidden="true" /> Create exam</Link>}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="relative">
          <label htmlFor="exam-search" className="sr-only">Search exams</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="exam-search" type="search" placeholder="Search by title" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className={`${inputClass} pl-9`} />
        </div>
        <div>
          <label htmlFor="exam-status-filter" className="sr-only">Filter by status</label>
          <select id="exam-status-filter" value={status} onChange={(e) => update({ status: e.target.value, page: undefined })} className={inputClass}>
            {statuses.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <DataTable
        caption="Exams"
        rows={data?.items}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(e) => e.id}
        empty={
          filtered ? <EmptyState title="No exams match" description="Try a different title or status." action={<Button variant="secondary" onClick={() => (setSearchInput(''), setParams({}, { replace: true }))}>Clear filters</Button>} />
                   : <EmptyState title="No exams yet" description={isTeacher ? 'Create your first exam from your question bank.' : 'Exams appear here once teachers create them.'} />
        }
        columns={[
          { header: 'Exam', cell: (e) => (<div><Link to={`${base}/exams/${e.id}`} className="font-medium text-brand-900 underline-offset-2 hover:underline">{e.title}</Link>{!isTeacher && <div className="text-xs text-muted">{e.ownerName}</div>}</div>) },
          { header: 'Subject and class', cell: (e) => <span>{e.subjectName} <span className="text-muted">· {e.className}</span></span> },
          { header: 'Opens', cell: (e) => formatDateTime(e.startsAt), className: 'whitespace-nowrap' },
          { header: 'Questions', cell: (e) => e.questionCount, className: 'tabular-nums' },
          { header: 'Status', cell: (e) => <ExamStatusBadge exam={e} /> },
        ]}
      />
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(p) => update({ page: p > 1 ? String(p) : undefined })} />}
    </div>
  )
}
