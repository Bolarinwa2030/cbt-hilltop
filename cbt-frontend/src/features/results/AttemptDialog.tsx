import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/api/http'
import { resultsApi } from '@/api/results'
import { Button } from '@/components/ui/Button'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/misc'
import { formatDateTime } from '@/lib/date'
import type { Exam } from '@/types/domain'
import { letter } from '../questions/QuestionFields'
import { formatDuration, percentOf } from './format'

function AdjustForm({ attemptId, total, current, onDone }: { attemptId: string; total: number; current: number; onDone: () => void }) {
  const qc = useQueryClient()
  const [score, setScore] = useState(String(current))
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const adjust = useMutation({
    mutationFn: () => resultsApi.adjustScore(attemptId, { score: Number(score), reason: reason.trim() }),
    onSuccess: () => {
      for (const key of ['results', 'attempt']) qc.invalidateQueries({ queryKey: [key] })
      toast.success('Score updated. The original is kept in the history.')
      onDone()
    },
    onError: (e) => (e instanceof ApiError && e.fieldErrors ? setErrors(e.fieldErrors) : setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')),
  })

  const submit = () => {
    const found: Record<string, string> = {}
    const n = Number(score)
    if (score.trim() === '' || Number.isNaN(n) || n < 0 || n > total) found.score = `Enter a score from 0 to ${total}.`
    else if (n === current) found.score = 'This is already the score.'
    if (reason.trim().length < 3) found.reason = 'Give a reason for the change.'
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length === 0) adjust.mutate()
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-line bg-canvas p-4">
      <FormError message={formError} />
      <Field id="adjust-score" label={`New score (out of ${total})`} error={errors.score}>
        {(a) => <input {...a} type="number" min={0} max={total} step={0.5} className={inputClass} value={score} onChange={(e) => setScore(e.target.value)} />}
      </Field>
      <Field id="adjust-reason" label="Reason" error={errors.reason} hint="Kept with the result so the change can be checked later.">
        {(a) => <textarea {...a} rows={2} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      <div className="flex justify-end gap-3">
        <Button variant="secondary" size="sm" onClick={onDone}>Cancel</Button>
        <Button size="sm" loading={adjust.isPending} onClick={submit}>Save score</Button>
      </div>
    </div>
  )
}

export function AttemptDialog({ attemptId, exam, canAdjust, adjustNote, onClose }: { attemptId: string; exam: Exam; canAdjust: boolean; adjustNote?: string; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['attempt', attemptId], queryFn: () => resultsApi.attempt(attemptId) })
  const [adjusting, setAdjusting] = useState(false)

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title={data ? data.studentName : 'Student result'} description={data ? `${data.admissionNo} · ${exam.title}` : undefined}>
      {isLoading && <div role="status" aria-label="Loading result" className="h-24 animate-pulse rounded-lg bg-brand-100" />}
      {error && <p role="alert" className="text-sm text-danger-600">We couldn’t load this result.</p>}
      {data && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted">Score</p>
              <p className="text-3xl font-bold tabular-nums text-brand-900">{data.score} <span className="text-lg font-semibold text-muted">/ {data.totalMarks}</span> <span className="text-lg text-muted">({percentOf(data.score, data.totalMarks)}%)</span></p>
              {data.adjusted && <p className="mt-1 text-sm text-muted">Adjusted by the teacher. Original score: {data.autoScore}.</p>}
            </div>
            <div className="text-right text-sm text-muted">
              <p>Submitted {formatDateTime(data.submittedAt)}</p>
              <p>Took {formatDuration(data.timeTakenSeconds)}</p>
              {data.leftWindowCount > 0 && <p className="mt-1"><Badge tone="warning">Left the exam window {data.leftWindowCount} {data.leftWindowCount === 1 ? 'time' : 'times'}</Badge></p>}
            </div>
          </div>

          <section aria-label="Adjust score">
            {canAdjust ? (
              adjusting ? <AdjustForm attemptId={attemptId} total={data.totalMarks} current={data.score} onDone={() => setAdjusting(false)} />
                        : <Button variant="secondary" size="sm" onClick={() => setAdjusting(true)}>Adjust score</Button>
            ) : adjustNote ? <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-muted">{adjustNote}</p> : null}
          </section>

          {data.adjustments.length > 0 && (
            <section aria-labelledby="history-heading">
              <h3 id="history-heading" className="mb-2 text-sm font-bold text-brand-900">Score history</h3>
              <ol className="space-y-2">
                {data.adjustments.map((a) => (
                  <li key={a.id} className="rounded-lg border border-line p-3 text-sm">
                    <p><strong>{a.changedBy}</strong> changed the score from {a.previousScore} to {a.newScore}</p>
                    <p className="mt-0.5 text-muted">“{a.reason}” · {formatDateTime(a.changedAt)}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section aria-labelledby="answers-heading">
            <h3 id="answers-heading" className="mb-2 text-sm font-bold text-brand-900">Answers</h3>
            <ol className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {data.answers.map((a, n) => {
                const right = a.chosenOptionId === a.correctOptionId
                return (
                  <li key={a.questionId} className="rounded-lg border border-line p-3">
                    <p className="flex items-start gap-2 text-sm font-medium">
                      {right ? <Check className="mt-0.5 size-4 shrink-0 text-success-600" aria-label="Correct" /> : <X className="mt-0.5 size-4 shrink-0 text-danger-600" aria-label={a.chosenOptionId ? 'Wrong' : 'Not answered'} />}
                      <span>{n + 1}. {a.text}</span>
                    </p>
                    <ul className="mt-2 space-y-1 pl-6 text-sm">
                      {a.options.map((o, i) => (
                        <li key={o.id} className="flex gap-2">
                          <span className="w-4 text-muted">{letter(i)}</span><span>{o.text}</span>
                          {o.id === a.correctOptionId && <Badge tone="success">Correct answer</Badge>}
                          {o.id === a.chosenOptionId && o.id !== a.correctOptionId && <Badge tone="danger">Student’s answer</Badge>}
                          {o.id === a.chosenOptionId && o.id === a.correctOptionId && <Badge>Student’s answer</Badge>}
                        </li>
                      ))}
                    </ul>
                    {!a.chosenOptionId && <p className="mt-1.5 pl-6 text-sm text-muted">Not answered</p>}
                  </li>
                )
              })}
            </ol>
          </section>
        </div>
      )}
    </Modal>
  )
}
