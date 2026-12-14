import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { questionsApi } from '@/api/questions'
import { Button } from '@/components/ui/Button'
import { FormError } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { ApiError } from '@/api/http'
import type { Question } from '@/types/domain'
import { PairSelect } from '../catalog/PairSelect'
import { useAssignmentOptions } from '../catalog/hooks'
import { emptyDraft, QuestionFields, validateDraft, type DraftQuestion } from './QuestionFields'

export function QuestionFormDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  const qc = useQueryClient()
  const { options: pairs } = useAssignmentOptions()
  const [pair, setPair] = useState(question ? `${question.classId}|${question.subjectId}` : '')
  const [draft, setDraft] = useState<DraftQuestion>(
    question ? { text: question.text, options: question.options.map((o) => o.text), correctIndex: question.options.findIndex((o) => o.id === question.correctOptionId) } : emptyDraft(),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => {
      const body = { text: draft.text.trim(), options: draft.options.map((o) => o.trim()), correctIndex: draft.correctIndex! }
      const [classId, subjectId] = pair.split('|') as [string, string]
      return question ? questionsApi.update(question.id, body) : questionsApi.create({ ...body, classId, subjectId })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['questions'] })
      toast.success(question ? 'Question updated' : 'Question added')
      onClose()
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors)
      else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    },
  })

  const submit = () => {
    const found = validateDraft(draft)
    if (!question && !pair) found.pair = 'Choose a subject and class.'
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length === 0) save.mutate()
  }

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} size="lg" title={question ? 'Edit question' : 'Add question'}>
      <div className="space-y-4">
        <FormError message={formError} />
        <PairSelect id="question-pair" value={pair} onChange={setPair} options={pairs} error={errors.pair} disabled={!!question} />
        <QuestionFields idPrefix="q" value={draft} onChange={setDraft} errors={errors} />
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={submit}>{question ? 'Save changes' : 'Add question'}</Button>
        </div>
      </div>
    </Modal>
  )
}
