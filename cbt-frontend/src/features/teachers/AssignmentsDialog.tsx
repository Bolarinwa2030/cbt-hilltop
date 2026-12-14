import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { teachersApi } from '@/api/people'
import { Button, IconButton } from '@/components/ui/Button'
import { FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { errorMessage } from '@/lib/forms'
import type { Assignment, Teacher } from '@/types/domain'
import { useClasses, useSubjects } from '../catalog/hooks'

/** What a teacher may write questions and exams for. This one list scopes everything they can see. */
export function AssignmentsDialog({ teacher, onClose }: { teacher: Teacher; onClose: () => void }) {
  const qc = useQueryClient()
  const classes = useClasses()
  const subjects = useSubjects()
  const [rows, setRows] = useState<Assignment[]>(teacher.assignments)
  const [error, setError] = useState<string | null>(null)

  const setRow = (i: number, patch: Partial<Assignment>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)))

  const save = useMutation({
    mutationFn: () => teachersApi.setAssignments(teacher.id, rows),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teachers'] })
      toast.success('Assignments saved')
      onClose()
    },
    onError: (e) => setError(errorMessage(e)),
  })

  const submit = () => {
    if (rows.some((r) => !r.classId || !r.subjectId)) return setError('Choose a class and a subject on every row, or remove the empty row.')
    const keys = rows.map((r) => `${r.classId}|${r.subjectId}`)
    if (new Set(keys).size !== keys.length) return setError('The same class and subject appears twice.')
    setError(null)
    save.mutate()
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={`Assignments for ${teacher.name}`}
      description="The teacher can write questions and exams, and see results, only for these classes and subjects."
    >
      <div className="space-y-3">
        <FormError message={error} />
        {rows.length === 0 && <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">No assignments yet. Add a class and subject below.</p>}
        {rows.map((row, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3">
            <div>
              <label htmlFor={`as-class-${i}`} className="mb-1.5 block text-sm font-medium">Class</label>
              <select id={`as-class-${i}`} value={row.classId} onChange={(e) => setRow(i, { classId: e.target.value })} className={inputClass}>
                <option value="">Choose class</option>
                {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`as-subject-${i}`} className="mb-1.5 block text-sm font-medium">Subject</label>
              <select id={`as-subject-${i}`} value={row.subjectId} onChange={(e) => setRow(i, { subjectId: e.target.value })} className={inputClass}>
                <option value="">Choose subject</option>
                {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <IconButton label={`Remove assignment ${i + 1}`} icon={Trash2} tone="danger" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} />
          </div>
        ))}
        <Button variant="secondary" size="sm" onClick={() => setRows((r) => [...r, { classId: '', subjectId: '' }])}>
          <Plus className="size-4" aria-hidden="true" /> Add assignment
        </Button>
        <div className="flex justify-end gap-3 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={submit}>Save assignments</Button>
        </div>
      </div>
    </Modal>
  )
}
