import { useQuery } from '@tanstack/react-query'
import { CircleCheck } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { studentApi } from '@/api/student'
import { FullPageLoader } from '@/components/FullPageLoader'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDateTime } from '@/lib/date'

/** Confirmation only. Students never see a score. */
export function SubmittedPage() {
  usePageTitle('Exam submitted')
  const { examId } = useParams()
  const state = useLocation().state as { submitted?: boolean; submittedAt?: string } | null
  const heading = useRef<HTMLHeadingElement>(null)
  const { data: exam, isLoading } = useQuery({ queryKey: ['student', 'exam', examId], queryFn: () => studentApi.exam(examId!) })
  useEffect(() => heading.current?.focus(), [exam])

  if (isLoading) return <FullPageLoader />
  // Someone typed this address without having submitted.
  if (!state?.submitted && exam && exam.status !== 'submitted') return <Navigate to={`/student/exams/${examId}/instructions`} replace />

  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      <CircleCheck className="mx-auto size-14 text-success-600" aria-hidden="true" />
      <h1 ref={heading} tabIndex={-1} className="mt-5 text-2xl font-bold tracking-tight text-brand-900 outline-none">Your exam has been submitted</h1>
      {exam && <p className="mt-2 text-muted">{exam.title} · {exam.subjectName}</p>}
      {state?.submittedAt && <p className="mt-1 text-sm text-muted">Submitted {formatDateTime(state.submittedAt)}</p>}
      <p className="mt-6 text-sm">Your answers have been received. You don’t need to do anything else, and you can close this page.</p>
      <Link to="/student" className="mt-8 inline-flex rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Back to my exams</Link>
    </div>
  )
}
