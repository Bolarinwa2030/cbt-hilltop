import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { classesApi } from '@/api/catalog'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { applyServerError, errorMessage } from '@/lib/forms'
import type { SchoolClass } from '@/types/domain'
import { useClasses } from '../catalog/hooks'

const schema = z.object({ name: z.string().trim().min(1, 'Enter a class name') })
type Values = z.infer<typeof schema>

function ClassDialog({ target, onClose }: { target: SchoolClass | 'new'; onClose: () => void }) {
  const qc = useQueryClient()
  const editing = target !== 'new' ? target : null
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema), defaultValues: { name: editing?.name ?? '' },
  })
  const save = useMutation({
    mutationFn: (v: Values) => (editing ? classesApi.update(editing.id, v) : classesApi.create(v)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['classes'] })
      toast.success(editing ? 'Class renamed' : 'Class added')
      onClose()
    },
    onError: (e) => setFormError(applyServerError(e, setError)),
  })
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={editing ? 'Rename class' : 'Add class'}>
      <form onSubmit={handleSubmit((v) => (setFormError(null), save.mutate(v)))} noValidate className="space-y-4">
        <FormError message={formError} />
        <Field id="class-name" label="Class name" error={errors.name?.message} hint="For example, JSS 2A or SS 3 Science">
          {(a) => <input {...a} className={inputClass} autoFocus {...register('name')} />}
        </Field>
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{editing ? 'Save' : 'Add class'}</Button>
        </div>
      </form>
    </Modal>
  )
}

export function ClassesPage() {
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useClasses()
  const [dialog, setDialog] = useState<SchoolClass | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<SchoolClass | null>(null)
  const remove = useMutation({
    mutationFn: (c: SchoolClass) => classesApi.remove(c.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['classes'] }); toast.success('Class deleted') },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setToDelete(null),
  })

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Classes"
        description="The classes students belong to. Teachers are assigned to a class and subject together."
        actions={<Button onClick={() => setDialog('new')}><Plus className="size-4" aria-hidden="true" /> Add class</Button>}
      />
      <DataTable
        caption="Classes"
        rows={data}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(c) => c.id}
        empty={<EmptyState title="No classes yet" description="Add your first class so you can register students." action={<Button onClick={() => setDialog('new')}>Add class</Button>} />}
        columns={[
          { header: 'Class', cell: (c) => <span className="font-medium">{c.name}</span> },
          { header: 'Students', cell: (c) => c.studentCount, className: 'tabular-nums' },
          {
            header: 'Actions', srOnlyHeader: true, className: 'w-24',
            cell: (c) => (
              <div className="flex justify-end">
                <IconButton label={`Rename ${c.name}`} icon={Pencil} onClick={() => setDialog(c)} />
                <IconButton label={`Delete ${c.name}`} icon={Trash2} tone="danger" onClick={() => setToDelete(c)} />
              </div>
            ),
          },
        ]}
      />
      {dialog && <ClassDialog target={dialog} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        title={`Delete ${toDelete?.name ?? 'class'}?`}
        description="This can’t be undone. A class that still has students can’t be deleted."
        confirmLabel="Delete class"
        destructive
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
