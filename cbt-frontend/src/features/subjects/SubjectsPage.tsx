import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { subjectsApi } from '@/api/catalog'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { applyServerError, errorMessage } from '@/lib/forms'
import type { Subject } from '@/types/domain'
import { useSubjects } from '../catalog/hooks'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a subject name'),
  code: z.string().trim().min(1, 'Enter a short code').max(6, 'Use 6 characters or fewer'),
})
type Values = z.infer<typeof schema>

function SubjectDialog({ target, onClose }: { target: Subject | 'new'; onClose: () => void }) {
  const qc = useQueryClient()
  const editing = target !== 'new' ? target : null
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema), defaultValues: { name: editing?.name ?? '', code: editing?.code ?? '' },
  })
  const save = useMutation({
    mutationFn: (v: Values) => (editing ? subjectsApi.update(editing.id, v) : subjectsApi.create(v)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subjects'] })
      toast.success(editing ? 'Subject updated' : 'Subject added')
      onClose()
    },
    onError: (e) => setFormError(applyServerError(e, setError)),
  })
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={editing ? 'Edit subject' : 'Add subject'}>
      <form onSubmit={handleSubmit((v) => (setFormError(null), save.mutate(v)))} noValidate className="space-y-4">
        <FormError message={formError} />
        <Field id="subject-name" label="Subject name" error={errors.name?.message}>
          {(a) => <input {...a} className={inputClass} autoFocus {...register('name')} />}
        </Field>
        <Field id="subject-code" label="Code" error={errors.code?.message} hint="Short code, such as MTH or ENG">
          {(a) => <input {...a} className={inputClass} {...register('code')} />}
        </Field>
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{editing ? 'Save' : 'Add subject'}</Button>
        </div>
      </form>
    </Modal>
  )
}

export function SubjectsPage() {
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useSubjects()
  const [dialog, setDialog] = useState<Subject | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<Subject | null>(null)
  const remove = useMutation({
    mutationFn: (s: Subject) => subjectsApi.remove(s.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['subjects'] }); toast.success('Subject deleted') },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setToDelete(null),
  })

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Subjects"
        description="The subjects questions and exams are written for."
        actions={<Button onClick={() => setDialog('new')}><Plus className="size-4" aria-hidden="true" /> Add subject</Button>}
      />
      <DataTable
        caption="Subjects"
        rows={data}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(s) => s.id}
        empty={<EmptyState title="No subjects yet" description="Add the subjects your school teaches." action={<Button onClick={() => setDialog('new')}>Add subject</Button>} />}
        columns={[
          { header: 'Subject', cell: (s) => <span className="font-medium">{s.name}</span> },
          { header: 'Code', cell: (s) => <Badge tone="brand">{s.code}</Badge> },
          {
            header: 'Actions', srOnlyHeader: true, className: 'w-24',
            cell: (s) => (
              <div className="flex justify-end">
                <IconButton label={`Edit ${s.name}`} icon={Pencil} onClick={() => setDialog(s)} />
                <IconButton label={`Delete ${s.name}`} icon={Trash2} tone="danger" onClick={() => setToDelete(s)} />
              </div>
            ),
          },
        ]}
      />
      {dialog && <SubjectDialog target={dialog} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        title={`Delete ${toDelete?.name ?? 'subject'}?`}
        description="This can’t be undone. A subject that has questions or exams can’t be deleted."
        confirmLabel="Delete subject"
        destructive
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
