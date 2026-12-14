import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Clock, Flag, TriangleAlert, WifiOff, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '@/api/http'
import { studentApi } from '@/api/student'
import { FullPageLoader } from '@/components/FullPageLoader'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/lib/cn'
import type { AttemptSession } from '@/types/domain'
import { letter } from '../../questions/QuestionFields'
import { formatClock } from './clock'
import { QuestionPalette } from './QuestionPalette'
import { useExamEngine, type SaveState } from './useExamEngine'

const saveText: Record<SaveState, string> = { saved: 'All answers saved', saving: 'Saving…', offline: 'Not saved yet. Waiting for connection', error: 'Not saved yet. Retrying' }

function ExamRunner({ examId, title, session }: { examId: string; title: string; session: AttemptSession }) {
  usePageTitle(title)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const onFinished = useCallback((submittedAt?: string) => {
    qc.invalidateQueries({ queryKey: ['student', 'exams'] })
    qc.invalidateQueries({ queryKey: ['student', 'exam', examId] })
    navigate(`/student/exams/${examId}/submitted`, { replace: true, state: { submitted: true, submittedAt } })
  }, [qc, navigate, examId])

  const e = useExamEngine(session, onFinished)
  const [confirming, setConfirming] = useState(false)
  const q = e.questions[e.index]!
  const last = e.index === e.questions.length - 1
  const isFlagged = e.flagged.includes(q.id)
  const notSaved = e.saveState === 'offline' || e.saveState === 'error'

  const summary = [
    `You have answered ${e.answered} of ${e.questions.length} questions.`,
    e.unanswered > 0 ? `${e.unanswered} ${e.unanswered === 1 ? 'is' : 'are'} unanswered.` : 'Every question has an answer.',
    e.flagged.length > 0 ? `${e.flagged.length} ${e.flagged.length === 1 ? 'is' : 'are'} flagged for review.` : '',
    'You can’t change your answers after you submit.',
  ].filter(Boolean).join(' ')

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-brand-900">{title}</h1>
            <p className="text-xs text-muted">{saveText[e.saveState]}</p>
          </div>
          <div className="flex items-center gap-3">
            <div
              role="timer"
              aria-label="Time remaining"
              className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 font-semibold tabular-nums',
                e.warning === 'one' ? 'bg-danger-50 text-danger-600' : e.warning === 'five' ? 'bg-warning-50 text-warning-600' : 'bg-brand-50 text-brand-900')}
            >
              <Clock className="size-4" aria-hidden="true" />
              {formatClock(e.remaining)}
            </div>
            <Button onClick={() => setConfirming(true)}>Submit</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-3 px-4 pt-4 empty:hidden">
        {e.warning !== 'none' && (
          <p role="status" className={cn('flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold', e.warning === 'one' ? 'bg-danger-50 text-danger-600' : 'bg-warning-50 text-warning-600')}>
            <Clock className="size-4" aria-hidden="true" />
            {e.warning === 'one' ? 'Less than 1 minute left. The exam submits itself when time runs out.' : 'Less than 5 minutes left.'}
          </p>
        )}
        {notSaved && (
          <p role="alert" className="flex items-center gap-2 rounded-lg bg-warning-50 px-4 py-2.5 text-sm text-warning-600">
            <WifiOff className="size-4 shrink-0" aria-hidden="true" />
            Your latest answers haven’t reached the server yet. Keep this page open. We’ll keep trying, and your answers are safe on this device.
          </p>
        )}
        {e.showLeftNotice && (
          <p role="status" className="flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm">
            <TriangleAlert className="size-4 shrink-0 text-warning-600" aria-hidden="true" />
            <span>You left the exam window{e.leftCount > 1 ? ` ${e.leftCount} times` : ''}. This is recorded. Please stay on this page until you finish.</span>
            <button type="button" aria-label="Dismiss" onClick={e.dismissLeftNotice} className="ml-auto grid size-7 place-items-center rounded hover:bg-brand-50"><X className="size-4" aria-hidden="true" /></button>
          </p>
        )}
      </div>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section>
          <p className="mb-3 text-sm font-semibold text-muted">Question {e.index + 1} of {e.questions.length}</p>
          <fieldset key={q.id}>
            <legend className="text-xl font-semibold leading-snug text-ink">{q.text}</legend>
            <div className="mt-6 space-y-3">
              {q.options.map((o, i) => {
                const selected = e.answers[q.id] === o.id
                return (
                  <label key={o.id} className={cn('flex cursor-pointer items-start gap-4 rounded-xl border-2 p-4 text-lg', selected ? 'border-brand-900 bg-brand-50' : 'border-line bg-white hover:border-brand-200')}>
                    <input type="radio" name={`q-${q.id}`} checked={selected} onChange={() => e.select(q.id, o.id)} className="mt-1.5 size-5 shrink-0 accent-[var(--color-brand-900)]" />
                    <span className="w-6 shrink-0 font-semibold text-muted" aria-hidden="true">{letter(i)}</span>
                    <span>{o.text}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button variant="secondary" disabled={e.index === 0} onClick={() => e.setIndex(e.index - 1)}><ChevronLeft className="size-4" aria-hidden="true" /> Previous</Button>
            {last
              ? <Button onClick={() => setConfirming(true)}>Review and submit</Button>
              : <Button onClick={() => e.setIndex(e.index + 1)}>Next <ChevronRight className="size-4" aria-hidden="true" /></Button>}
            <Button variant="ghost" aria-pressed={isFlagged} onClick={() => e.toggleFlag(q.id)}>
              <Flag className={cn('size-4', isFlagged && 'fill-accent-500 text-accent-600')} aria-hidden="true" />
              {isFlagged ? 'Flagged for review' : 'Flag for review'}
            </Button>
            {e.answers[q.id] && <Button variant="ghost" onClick={() => e.select(q.id, null)}>Clear answer</Button>}
          </div>
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-sm font-bold text-brand-900">Questions · {e.answered} of {e.questions.length} answered</h2>
          <QuestionPalette questions={e.questions} answers={e.answers} flagged={e.flagged} index={e.index} onGo={e.setIndex} />
        </aside>
      </main>

      {e.submitError && !confirming && <p role="alert" className="mx-auto max-w-6xl px-4 pb-6 text-sm text-danger-600">{e.submitError}</p>}

      <ConfirmDialog
        open={confirming}
        title="Submit your exam?"
        description={e.submitError ? `${summary} ${e.submitError}` : summary}
        confirmLabel="Submit exam"
        loading={e.submitting}
        onConfirm={() => void e.submit('manual')}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}

/** Starts (or resumes) the attempt, then hands over to the runner. */
export function ExamPage() {
  const { examId } = useParams()
  const exam = useQuery({ queryKey: ['student', 'exam', examId], queryFn: () => studentApi.exam(examId!) })
  const attempt = useQuery({
    queryKey: ['student', 'attempt', examId],
    queryFn: () => studentApi.start(examId!),
    staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })

  if (attempt.error) {
    const error = attempt.error
    if (error instanceof ApiError && error.code === 'ALREADY_SUBMITTED') return <Navigate to={`/student/exams/${examId}/submitted`} replace state={{ submitted: true }} />
    return (
      <div role="alert" className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-md">
          <h1 className="text-2xl font-bold text-brand-900">{error instanceof ApiError && error.code === 'EXAM_NOT_OPEN' ? 'This exam isn’t open' : 'We couldn’t start your exam'}</h1>
          <p className="mt-2 text-muted">{error.message}</p>
          <Link to="/student" className="mt-6 inline-flex rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Back to my exams</Link>
        </div>
      </div>
    )
  }
  if (!attempt.data || !exam.data) return <FullPageLoader label="Starting your exam" />
  return <ExamRunner key={attempt.data.attemptId} examId={examId!} title={exam.data.title} session={attempt.data} />
}
