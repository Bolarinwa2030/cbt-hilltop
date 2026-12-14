import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { examsApi } from '@/api/exams'
import { resultsApi } from '@/api/results'
import { Button } from '@/components/ui/Button'
import { FormError } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { errorMessage } from '@/lib/forms'
import { letter } from '../questions/QuestionFields'

/** Fixes a wrong answer key once, and re-scores every student who answered the question. */
export function CorrectKeyDialog({ examId, questionId, onClose }: { examId: string; questionId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const { data: exam, isLoading } = useQuery({ queryKey: ['exam-preview', examId], queryFn: () => examsApi.preview(examId) })
  const question = exam?.questions.find((q) => q.id === questionId)
  const [choice, setChoice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const selected = choice ?? question?.correctOptionId ?? ''

  const save = useMutation({
    mutationFn: () => resultsApi.correctKey(examId, questionId, selected),
    onSuccess: ({ rescored }) => {
      for (const key of ['results', 'attempt', 'exam-preview', 'questions']) qc.invalidateQueries({ queryKey: [key] })
      toast.success(`Answer key corrected. ${rescored} ${rescored === 1 ? 'result was' : 'results were'} re-scored.`)
      onClose()
    },
    onError: (e) => setError(errorMessage(e)),
  })

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Correct the answer key" description="Everyone who took this exam is re-scored. Scores you adjusted by hand keep their adjusted value.">
      {isLoading || !question ? <div role="status" aria-label="Loading question" className="h-24 animate-pulse rounded-lg bg-brand-100" /> : (
        <div className="space-y-4">
          <FormError message={error} />
          <fieldset>
            <legend className="mb-3 text-sm font-medium">{question.text}</legend>
            <div className="space-y-2">
              {question.options.map((o, i) => (
                <label key={o.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line p-3 text-sm hover:bg-brand-50/50">
                  <input type="radio" name="correct-option" checked={selected === o.id} onChange={() => setChoice(o.id)} className="size-4 accent-[var(--color-brand-900)]" />
                  <span className="w-4 text-muted">{letter(i)}</span><span>{o.text}</span>
                  {o.id === question.correctOptionId && <span className="ml-auto text-xs font-semibold text-muted">Current answer</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button loading={save.isPending} disabled={selected === question.correctOptionId} onClick={() => (setError(null), save.mutate())}>Correct and re-score</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
