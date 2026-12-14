import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { studentApi } from '@/api/student'
import { FullPageLoader } from '@/components/FullPageLoader'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/misc'
import { formatDateTime } from '@/lib/date'

export function InstructionsPage() {
  const { examId } = useParams()
  const navigate = useNavigate()
  const [agreed, setAgreed] = useState(false)
  const { data: exam, isLoading, error } = useQuery({ queryKey: ['student', 'exam', examId], queryFn: () => studentApi.exam(examId!) })

  if (isLoading) return <FullPageLoader label="Loading" />
  if (error || !exam) return <div role="alert" className="py-16 text-center"><p className="font-semibold text-brand-900">We couldn’t find that exam</p><Link to="/student" className="mt-3 inline-block font-semibold text-brand-700 underline">Back to my exams</Link></div>
  if (exam.status === 'submitted') return <Navigate to={`/student/exams/${exam.id}/submitted`} replace state={{ submitted: true }} />

  const canStart = exam.status === 'available' || exam.status === 'in_progress'
  const resuming = exam.status === 'in_progress'

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={exam.title} description={`${exam.subjectName} · ${exam.className}`} />
      <dl className="mb-6 grid grid-cols-3 gap-4 rounded-xl border border-line bg-white p-5 text-center">
        <div><dt className="text-xs font-semibold text-muted">Questions</dt><dd className="mt-1 text-xl font-bold">{exam.questionCount}</dd></div>
        <div><dt className="text-xs font-semibold text-muted">Time allowed</dt><dd className="mt-1 text-xl font-bold">{exam.durationMinutes} min</dd></div>
        <div><dt className="text-xs font-semibold text-muted">Open until</dt><dd className="mt-1 text-sm font-bold">{formatDateTime(exam.endsAt)}</dd></div>
      </dl>

      {!canStart ? (
        <div role="status" className="rounded-xl border border-line bg-white p-6 text-center">
          <p className="font-semibold text-brand-900">{exam.status === 'upcoming' ? 'This exam hasn’t opened yet' : 'This exam has closed'}</p>
          <p className="mt-1 text-sm text-muted">{exam.status === 'upcoming' ? `It opens ${formatDateTime(exam.startsAt)}.` : 'You can no longer take it. Speak to your teacher if you think this is a mistake.'}</p>
          <Link to="/student" className="mt-4 inline-block font-semibold text-brand-700 underline">Back to my exams</Link>
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-line bg-white p-6">
            <h2 className="text-base font-bold text-brand-900">Before you start</h2>
            {exam.instructions && <p className="mt-2 whitespace-pre-line text-sm">{exam.instructions}</p>}
            <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm">
              <li>You have {exam.durationMinutes} minutes. The clock keeps running if you close the page or lose your connection.</li>
              <li>Your answers save as you go. You can change them and move between questions until you submit.</li>
              <li>The exam submits itself when time runs out.</li>
              <li>Leaving this window or switching tabs during the exam is recorded.</li>
              <li>You can only take this exam once.</li>
            </ul>
          </section>
          <label className="mt-5 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand-900)]" />
            I have read and understood these instructions.
          </label>
          <div className="mt-5 flex gap-3">
            <Link to="/student" className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50">Not now</Link>
            <Button disabled={!agreed} onClick={() => navigate(`/student/exams/${exam.id}/take`)}>{resuming ? 'Continue exam' : 'Start exam'}</Button>
          </div>
        </>
      )}
    </div>
  )
}
