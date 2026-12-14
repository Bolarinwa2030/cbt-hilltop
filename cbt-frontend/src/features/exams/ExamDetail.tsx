import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Info } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '@/api/http'
import { examsApi } from '@/api/exams'
import { FullPageLoader } from '@/components/FullPageLoader'
import { Button } from '@/components/ui/Button'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatDateTime } from '@/lib/date'
import { errorMessage } from '@/lib/forms'
import { letter } from '../questions/QuestionFields'
import { ExamStatusBadge } from './ExamStatusBadge'

function RejectDialog({ examId, onClose }: { examId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const reject = useMutation({
    mutationFn: () => examsApi.reject(examId, comment.trim()),
    onSuccess: () => {
      for (const key of ['exams', 'exam', 'exam-preview', 'dashboard']) qc.invalidateQueries({ queryKey: [key] })
      toast.success('Sent back to the teacher')
      onClose()
    },
    onError: (e) => (e instanceof ApiError && e.fieldErrors?.comment ? setError(e.fieldErrors.comment) : setFormError(errorMessage(e))),
  })
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Request changes" description="The teacher sees your note and can fix the exam and send it again.">
      <div className="space-y-4">
        <FormError message={formError} />
        <Field id="reject-comment" label="What needs to change?" error={error}>
          {(a) => <textarea {...a} rows={4} autoFocus className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />}
        </Field>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={reject.isPending} onClick={() => (comment.trim() ? (setError(undefined), reject.mutate()) : setError('Tell the teacher what to change.'))}>Send back</Button>
        </div>
      </div>
    </Modal>
  )
}

/** Read-only view of an exam with its questions and answer keys. Admins can approve or send back pending exams. */
export function ExamDetail({ examId }: { examId: string }) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const base = isAdmin ? '/admin' : '/teacher'
  const { data: exam, isLoading, error } = useQuery({ queryKey: ['exam-preview', examId], queryFn: () => examsApi.preview(examId) })
  const [rejecting, setRejecting] = useState(false)

  const approve = useMutation({
    mutationFn: () => examsApi.approve(examId),
    onSuccess: () => {
      for (const key of ['exams', 'exam', 'exam-preview', 'dashboard']) qc.invalidateQueries({ queryKey: [key] })
      toast.success('Exam approved. Students in the class can now see it.')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <FullPageLoader label="Loading exam" />
  if (error || !exam) return <div role="alert" className="mx-auto max-w-lg py-16 text-center"><p className="font-semibold text-brand-900">We couldn’t load this exam</p><Link to={`${base}/exams`} className="mt-3 inline-block font-semibold text-brand-700 underline">Back to exams</Link></div>

  const total = exam.questionCount * exam.marksPerQuestion
  const facts: [string, string][] = [
    ['Subject', exam.subjectName], ['Class', exam.className], ['Teacher', exam.ownerName],
    ['Opens', formatDateTime(exam.startsAt)], ['Closes', formatDateTime(exam.endsAt)], ['Duration', `${exam.durationMinutes} minutes`],
    ['Questions', `${exam.questionCount} · ${total} marks`], ['Pass mark', `${exam.passMark}%`],
    ['Shuffling', [exam.shuffleQuestions && 'questions', exam.shuffleOptions && 'options'].filter(Boolean).join(' and ') || 'none'],
  ]
  const note =
    exam.status === 'pending_approval' ? (isAdmin ? null : 'Waiting for the administrator. You can’t edit the exam until they respond.')
    : exam.status === 'approved' && exam.phase !== 'upcoming' ? 'This exam has opened, so it can no longer be edited.' : null

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={exam.title}
        description={undefined}
        actions={exam.status === 'pending_approval' && isAdmin && (
          <>
            <Button variant="secondary" onClick={() => setRejecting(true)}>Request changes</Button>
            <Button loading={approve.isPending} onClick={() => approve.mutate()}><Check className="size-4" aria-hidden="true" /> Approve</Button>
          </>
        )}
      />
      <div className="-mt-4 mb-5 flex items-center gap-3"><ExamStatusBadge exam={exam} /><Link to={`${base}/exams`} className="text-sm font-semibold text-brand-700 underline">Back to exams</Link></div>

      {note && <div role="status" className="mb-5 flex gap-3 rounded-xl border border-line bg-white p-4 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" /><p>{note}</p></div>}
      {exam.status === 'rejected' && exam.rejectionComment && <div role="status" className="mb-5 rounded-xl border border-danger-600/30 bg-danger-50 p-4 text-sm"><p className="font-semibold text-danger-600">Changes requested</p><p className="mt-0.5">{exam.rejectionComment}</p></div>}

      <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-line bg-white p-5 sm:grid-cols-3">
        {facts.map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-muted">{k}</dt><dd className="mt-0.5 text-sm font-medium">{v}</dd></div>)}
      </dl>
      {exam.instructions && <section className="mt-5 rounded-xl border border-line bg-white p-5"><h2 className="text-sm font-bold text-brand-900">Instructions for students</h2><p className="mt-1 whitespace-pre-line text-sm">{exam.instructions}</p></section>}

      <section className="mt-5" aria-labelledby="exam-questions">
        <h2 id="exam-questions" className="mb-3 text-base font-bold text-brand-900">Questions and answers</h2>
        <ol className="space-y-3">
          {exam.questions.map((q, n) => (
            <li key={q.id} className="rounded-xl border border-line bg-white p-4">
              <p className="text-sm font-medium"><span className="text-muted">{n + 1}.</span> {q.text}</p>
              <ul className="mt-2 space-y-1">
                {q.options.map((o, i) => (
                  <li key={o.id} className={o.id === q.correctOptionId ? 'flex gap-2 rounded-md bg-success-50 px-2 py-1 text-sm font-semibold text-success-600' : 'flex gap-2 px-2 py-1 text-sm'}>
                    <span className="w-4">{letter(i)}</span><span>{o.text}</span>
                    {o.id === q.correctOptionId && <span className="ml-auto whitespace-nowrap">Correct answer</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
      {rejecting && <RejectDialog examId={examId} onClose={() => setRejecting(false)} />}
    </div>
  )
}

export function ExamReviewPage() {
  const { examId } = useParams()
  return <ExamDetail examId={examId!} />
}
