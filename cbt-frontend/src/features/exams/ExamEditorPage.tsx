import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Info, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '@/api/http'
import { examsApi } from '@/api/exams'
import { questionsApi } from '@/api/questions'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { FullPageLoader } from '@/components/FullPageLoader'
import { PageHeader } from '@/components/ui/misc'
import { fromLocalInput, toLocalInput } from '@/lib/date'
import type { Exam, ExamInput } from '@/types/domain'
import { PairSelect } from '../catalog/PairSelect'
import { useAssignmentOptions } from '../catalog/hooks'
import { ExamDetail } from './ExamDetail'
import { QuestionPicker } from './QuestionPicker'

interface FormState {
  title: string; pair: string; durationMinutes: string; startsAt: string; endsAt: string; marksPerQuestion: string; passMark: string
  shuffleQuestions: boolean; shuffleOptions: boolean; instructions: string; questionIds: string[]
}

const blank = (): FormState => ({
  title: '', pair: '', durationMinutes: '30', startsAt: '', endsAt: '', marksPerQuestion: '1', passMark: '50',
  shuffleQuestions: true, shuffleOptions: false, instructions: 'Answer every question. Once you start, the timer keeps running and you cannot restart.', questionIds: [],
})
const fromExam = (e: Exam): FormState => ({
  title: e.title, pair: `${e.classId}|${e.subjectId}`, durationMinutes: String(e.durationMinutes), startsAt: toLocalInput(e.startsAt), endsAt: toLocalInput(e.endsAt),
  marksPerQuestion: String(e.marksPerQuestion), passMark: String(e.passMark), shuffleQuestions: e.shuffleQuestions, shuffleOptions: e.shuffleOptions,
  instructions: e.instructions, questionIds: e.questionIds,
})

export function validateExamForm(f: FormState, forSubmit: boolean): Record<string, string> {
  const errors: Record<string, string> = {}
  const duration = Number(f.durationMinutes)
  if (!f.title.trim()) errors.title = 'Enter a title.'
  if (!f.pair) errors.pair = 'Choose a subject and class.'
  if (!Number.isInteger(duration) || duration < 1 || duration > 300) errors.durationMinutes = 'Enter a whole number of minutes, from 1 to 300.'
  const start = Date.parse(fromLocalInput(f.startsAt)), end = Date.parse(fromLocalInput(f.endsAt))
  if (Number.isNaN(start)) errors.startsAt = 'Choose when the exam opens.'
  if (Number.isNaN(end)) errors.endsAt = 'Choose when the exam closes.'
  else if (!Number.isNaN(start) && end <= start) errors.endsAt = 'The exam must close after it opens.'
  else if (!Number.isNaN(start) && !errors.durationMinutes && end - start < duration * 60_000) errors.endsAt = 'The window is shorter than the exam duration.'
  if (!(Number(f.marksPerQuestion) > 0)) errors.marksPerQuestion = 'Marks per question must be more than 0.'
  const pass = Number(f.passMark)
  if (f.passMark === '' || !(pass >= 0 && pass <= 100)) errors.passMark = 'Enter a pass mark from 0 to 100.'
  if (forSubmit && f.questionIds.length === 0) errors.questionIds = 'Choose at least one question before sending for approval.'
  return errors
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
      <h2 className="mb-4 text-base font-bold text-brand-900">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function ExamForm({ exam }: { exam: Exam | null }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { options: pairs } = useAssignmentOptions()
  const [f, setF] = useState<FormState>(() => (exam ? fromExam(exam) : blank()))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setF((s) => ({ ...s, [key]: value }))
  const [classId, subjectId] = f.pair.split('|') as [string?, string?]

  const questions = useQuery({
    queryKey: ['questions', { picker: true, classId, subjectId }],
    queryFn: () => questionsApi.list({ classId, subjectId, pageSize: 100 }),
    enabled: !!f.pair,
  })

  const payload = (): ExamInput => ({
    title: f.title.trim(), classId: classId!, subjectId: subjectId!, durationMinutes: Number(f.durationMinutes),
    startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt), questionIds: f.questionIds,
    marksPerQuestion: Number(f.marksPerQuestion), passMark: Number(f.passMark), shuffleQuestions: f.shuffleQuestions, shuffleOptions: f.shuffleOptions, instructions: f.instructions.trim(),
  })

  const run = useMutation({
    mutationFn: async (mode: 'draft' | 'submit') => {
      const saved = exam ? await examsApi.update(exam.id, payload()) : await examsApi.create(payload())
      // Editing an approved exam already sends it back for approval, so only drafts and rejected exams need the extra call.
      if (mode === 'submit' && (saved.status === 'draft' || saved.status === 'rejected')) await examsApi.submitForApproval(saved.id)
      return { saved, mode }
    },
    onSuccess: ({ saved, mode }) => {
      qc.invalidateQueries({ queryKey: ['exams'] })
      qc.invalidateQueries({ queryKey: ['exam', saved.id] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      if (mode === 'submit') {
        toast.success('Sent to the administrator for approval')
        navigate('/teacher/exams')
      } else if (saved.status === 'pending_approval') {
        toast.success('Saved. The exam is back with the administrator for approval.')
        navigate('/teacher/exams')
      } else {
        toast.success(exam ? 'Changes saved' : 'Draft saved')
        if (!exam) navigate(`/teacher/exams/${saved.id}`, { replace: true })
      }
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fieldErrors) {
        const { classId: c, ...rest } = e.fieldErrors
        setErrors({ ...rest, ...(c ? { pair: c } : {}) })
      } else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    },
  })

  const remove = useMutation({
    mutationFn: () => examsApi.remove(exam!.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['exams'] }); toast.success('Draft deleted'); navigate('/teacher/exams') },
    onError: (e) => { setConfirmDelete(false); setFormError(e instanceof ApiError ? e.message : 'Could not delete.') },
  })

  const go = (mode: 'draft' | 'submit') => {
    const found = validateExamForm(f, mode === 'submit')
    setErrors(found)
    setFormError(Object.keys(found).length ? 'Some details need fixing. They are marked below.' : null)
    if (Object.keys(found).length === 0) run.mutate(mode)
  }

  const inputs = (key: keyof FormState & string) => ({ className: inputClass, value: f[key] as string, onChange: (e: { target: { value: string } }) => set(key, e.target.value as never) })

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={exam ? 'Edit exam' : 'Create exam'} description="Set the details, choose questions from your bank, then send it to the administrator for approval." />

      {exam?.status === 'rejected' && exam.rejectionComment && (
        <div role="status" className="mb-5 flex gap-3 rounded-xl border border-danger-600/30 bg-danger-50 p-4 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger-600" aria-hidden="true" />
          <div><p className="font-semibold text-danger-600">The administrator asked for changes</p><p className="mt-0.5">{exam.rejectionComment}</p></div>
        </div>
      )}
      {exam?.status === 'approved' && (
        <div role="status" className="mb-5 flex gap-3 rounded-xl border border-warning-600/30 bg-warning-50 p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-warning-600" aria-hidden="true" />
          <p>This exam is approved. If you save changes, it goes back to the administrator for approval.</p>
        </div>
      )}

      <div className="space-y-5">
        <FormError message={formError} />
        <Section title="Details">
          <Field id="exam-title" label="Title" error={errors.title}>{(a) => <input {...a} {...inputs('title')} />}</Field>
          <PairSelect id="exam-pair" value={f.pair} onChange={(v) => setF((s) => ({ ...s, pair: v, questionIds: [] }))} options={pairs} error={errors.pair} disabled={!!exam} />
          <Field id="exam-instructions" label="Instructions for students" hint="Shown before the exam starts.">
            {(a) => <textarea {...a} rows={3} className={inputClass} value={f.instructions} onChange={(e) => set('instructions', e.target.value)} />}
          </Field>
        </Section>

        <Section title="Timing">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="exam-starts" label="Opens" error={errors.startsAt}>{(a) => <input {...a} type="datetime-local" {...inputs('startsAt')} />}</Field>
            <Field id="exam-ends" label="Closes" error={errors.endsAt} hint="Students can start any time between opening and closing.">{(a) => <input {...a} type="datetime-local" {...inputs('endsAt')} />}</Field>
          </div>
          <Field id="exam-duration" label="Duration (minutes)" error={errors.durationMinutes} hint="How long each student has once they start.">
            {(a) => <input {...a} type="number" min={1} max={300} {...inputs('durationMinutes')} />}
          </Field>
        </Section>

        <Section title="Marking and order">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="exam-marks" label="Marks per question" error={errors.marksPerQuestion}>{(a) => <input {...a} type="number" min={0.5} step={0.5} {...inputs('marksPerQuestion')} />}</Field>
            <Field id="exam-pass" label="Pass mark (%)" error={errors.passMark}>{(a) => <input {...a} type="number" min={0} max={100} {...inputs('passMark')} />}</Field>
          </div>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={f.shuffleQuestions} onChange={(e) => set('shuffleQuestions', e.target.checked)} className="size-4 accent-[var(--color-brand-900)]" /> Shuffle the order of questions for each student</label>
          <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={f.shuffleOptions} onChange={(e) => set('shuffleOptions', e.target.checked)} className="size-4 accent-[var(--color-brand-900)]" /> Shuffle the options within each question</label>
        </Section>

        <Section title="Questions">
          <QuestionPicker pairChosen={!!f.pair} questions={questions.data?.items} isLoading={questions.isLoading} selected={f.questionIds} onChange={(ids) => set('questionIds', ids)} marksPerQuestion={Number(f.marksPerQuestion) || 0} error={errors.questionIds} />
        </Section>

        <div className="flex flex-wrap items-center justify-between gap-3 pb-8">
          <div className="flex gap-3">
            <Link to="/teacher/exams" className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50">Back</Link>
            {exam?.status === 'draft' && <Button variant="ghost" onClick={() => setConfirmDelete(true)}>Delete draft</Button>}
          </div>
          <div className="flex gap-3">
            <Button variant="secondary" loading={run.isPending && run.variables === 'draft'} disabled={run.isPending} onClick={() => go('draft')}>{exam ? 'Save changes' : 'Save draft'}</Button>
            <Button loading={run.isPending && run.variables === 'submit'} disabled={run.isPending} onClick={() => go('submit')}>Send for approval</Button>
          </div>
        </div>
      </div>

      <ConfirmDialog open={confirmDelete} title="Delete this draft?" description="This can’t be undone." confirmLabel="Delete draft" destructive loading={remove.isPending} onConfirm={() => remove.mutate()} onCancel={() => setConfirmDelete(false)} />
    </div>
  )
}

/** New exam, or an existing one. Exams that can no longer be edited open read-only instead. */
export function ExamEditorPage() {
  const { examId } = useParams()
  const exam = useQuery({ queryKey: ['exam', examId], queryFn: () => examsApi.get(examId!), enabled: !!examId })
  if (!examId) return <ExamForm exam={null} />
  if (exam.isLoading) return <FullPageLoader label="Loading exam" />
  if (exam.error || !exam.data) return <div role="alert" className="mx-auto max-w-lg py-16 text-center"><p className="font-semibold text-brand-900">We couldn’t find that exam</p><Link to="/teacher/exams" className="mt-3 inline-block font-semibold text-brand-700 underline">Back to my exams</Link></div>
  const e = exam.data
  const editable = e.status === 'draft' || e.status === 'rejected' || (e.status === 'approved' && e.phase === 'upcoming')
  return editable ? <ExamForm key={e.id} exam={e} /> : <ExamDetail examId={e.id} />
}
