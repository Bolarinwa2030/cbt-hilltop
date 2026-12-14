import { useQuery } from '@tanstack/react-query'
import { Clock, FileQuestion } from 'lucide-react'
import { Link } from 'react-router-dom'
import { studentApi } from '@/api/student'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatDateTime } from '@/lib/date'
import type { StudentExam } from '@/types/domain'

function ExamCard({ exam }: { exam: StudentExam }) {
  const action =
    exam.status === 'available' || exam.status === 'in_progress' ? (
      <Link to={`/student/exams/${exam.id}/instructions`} className="inline-flex rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
        {exam.status === 'in_progress' ? 'Continue exam' : 'Start exam'}<span className="sr-only">: {exam.title}</span>
      </Link>
    ) : exam.status === 'upcoming' ? (
      <p className="text-sm text-muted">Opens {formatDateTime(exam.startsAt)}</p>
    ) : exam.status === 'submitted' ? (
      <Badge tone="success">Submitted</Badge>
    ) : (
      <Badge tone="danger">Missed. The exam has closed</Badge>
    )
  return (
    <li className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-white p-5">
      <div>
        <h3 className="font-bold text-brand-900">{exam.title}</h3>
        <p className="mt-0.5 text-sm text-muted">{exam.subjectName} · {exam.className}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5"><FileQuestion className="size-4 text-muted" aria-hidden="true" /> {exam.questionCount} questions</span>
          <span className="inline-flex items-center gap-1.5"><Clock className="size-4 text-muted" aria-hidden="true" /> {exam.durationMinutes} minutes</span>
        </p>
        {exam.status === 'available' && <p className="mt-2 text-sm text-muted">Open until {formatDateTime(exam.endsAt)}</p>}
      </div>
      <div>{action}</div>
    </li>
  )
}

function Group({ title, exams }: { title: string; exams: StudentExam[] }) {
  if (exams.length === 0) return null
  return (
    <section className="mb-8" aria-labelledby={`grp-${title}`}>
      <h2 id={`grp-${title}`} className="mb-3 text-base font-bold text-brand-900">{title}</h2>
      <ul className="grid gap-4 sm:grid-cols-2">{exams.map((e) => <ExamCard key={e.id} exam={e} />)}</ul>
    </section>
  )
}

export function StudentDashboard() {
  const { user } = useAuth()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['student', 'exams'], queryFn: studentApi.exams, refetchInterval: 30_000, refetchOnWindowFocus: true })
  const first = user?.name.split(' ')[0]
  const by = (...s: StudentExam['status'][]) => (data ?? []).filter((e) => s.includes(e.status))

  return (
    <div>
      <PageHeader title={`Hello, ${first}`} description="Your exams are listed here. Start one when it shows as open." />
      {isLoading && <div role="status" className="h-32 animate-pulse rounded-xl bg-brand-100" aria-label="Loading your exams" />}
      {error && (
        <div role="alert" className="rounded-xl border border-line bg-white p-8 text-center">
          <p className="font-semibold text-brand-900">We couldn’t load your exams</p>
          <button type="button" onClick={() => refetch()} className="mt-3 font-semibold text-brand-700 underline">Try again</button>
        </div>
      )}
      {data && data.length === 0 && <div className="rounded-xl border border-line bg-white"><EmptyState title="No exams yet" description="When your teacher schedules an exam for your class, it appears here." /></div>}
      {data && (
        <>
          <Group title="Open now" exams={by('available', 'in_progress')} />
          <Group title="Coming up" exams={by('upcoming')} />
          <Group title="Completed" exams={by('submitted')} />
          <Group title="Missed" exams={by('missed')} />
        </>
      )}
    </div>
  )
}
