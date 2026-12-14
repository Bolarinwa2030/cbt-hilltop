import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { questionsApi } from '@/api/questions'
import { Button } from '@/components/ui/Button'
import { FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { errorMessage } from '@/lib/forms'
import { PairSelect } from '../catalog/PairSelect'
import { useAssignmentOptions } from '../catalog/hooks'
import { QuestionFields, validateDraft, type DraftQuestion } from './QuestionFields'

interface ReviewItem { key: number; draft: DraftQuestion; issues: string[] }

/**
 * Two steps: upload a Word file (the server reads it), then review and fix every question before anything is saved.
 */
export function ImportQuestionsDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const { options: pairs } = useAssignmentOptions()
  const [pair, setPair] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [items, setItems] = useState<ReviewItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)

  const [classId, subjectId] = pair.split('|')

  const read = useMutation({
    mutationFn: () => questionsApi.previewImport(file!, { classId: classId!, subjectId: subjectId! }),
    onSuccess: ({ items: parsed }) => {
      if (parsed.length === 0) return setError('We couldn’t find any questions in that document. Check the layout and try again.')
      setItems(parsed.map((p, i) => ({ key: i, issues: p.issues, draft: { text: p.text, options: p.options, correctIndex: p.correctIndex } })))
    },
    onError: (e) => setError(errorMessage(e)),
  })

  const save = useMutation({
    mutationFn: () =>
      questionsApi.bulkCreate({
        classId: classId!, subjectId: subjectId!,
        questions: items!.map(({ draft }) => ({ text: draft.text.trim(), options: draft.options.map((o) => o.trim()), correctIndex: draft.correctIndex! })),
      }),
    onSuccess: ({ created }) => {
      qc.invalidateQueries({ queryKey: ['questions'] })
      toast.success(`${created} questions added`)
      onClose()
    },
    onError: (e) => setError(errorMessage(e)),
  })

  const startReading = () => {
    if (!pair) return setError('Choose a subject and class first.')
    if (!file) return setError('Choose a Word document first.')
    setError(null)
    read.mutate()
  }

  const problems = items?.filter((i) => Object.keys(validateDraft(i.draft)).length > 0).length ?? 0
  const trySave = () => {
    setShowErrors(true)
    if (problems > 0) return setError(`${problems} question${problems === 1 ? ' needs' : 's need'} attention before you can save.`)
    setError(null)
    save.mutate()
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title="Import questions from Word"
      description={items ? 'Check each question. Nothing is saved until you press Save.' : 'Upload a Word document and we’ll read the questions out of it.'}
    >
      <div className="space-y-4">
        <FormError message={error} />

        {!items ? (
          <>
            <PairSelect id="import-pair" value={pair} onChange={setPair} options={pairs} />
            <div>
              <label htmlFor="import-file" className="mb-1.5 block text-sm font-medium">Word document</label>
              <input id="import-file" type="file" accept=".doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={inputClass} />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={onClose}>Cancel</Button>
              <Button loading={read.isPending} onClick={startReading}>Read document</Button>
            </div>
          </>
        ) : (
          <>
            <p role="status" className="text-sm">
              <strong>{items.length}</strong> questions found{problems > 0 && <>, <strong className="text-danger-600">{problems}</strong> need attention</>}.
            </p>
            <ol className="max-h-[50dvh] space-y-4 overflow-y-auto pr-1">
              {items.map((item, n) => {
                const errors = showErrors ? validateDraft(item.draft) : {}
                return (
                  <li key={item.key} className="rounded-xl border border-line p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Question {n + 1}</h3>
                      <Button variant="ghost" size="sm" onClick={() => setItems((all) => all!.filter((x) => x.key !== item.key))}>
                        <Trash2 className="size-4" aria-hidden="true" /> Remove
                      </Button>
                    </div>
                    {item.issues.length > 0 && <p className="mb-3 rounded-lg bg-warning-50 px-3 py-2 text-sm text-warning-600">{item.issues.join(' ')}</p>}
                    <QuestionFields
                      idPrefix={`imp-${item.key}`}
                      value={item.draft}
                      errors={errors}
                      onChange={(draft) => setItems((all) => all!.map((x) => (x.key === item.key ? { ...x, draft } : x)))}
                    />
                  </li>
                )
              })}
            </ol>
            <div className="flex justify-end gap-3 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => (setItems(null), setShowErrors(false), setError(null))}>Back</Button>
              <Button disabled={items.length === 0} loading={save.isPending} onClick={trySave}>Save {items.length} questions</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
