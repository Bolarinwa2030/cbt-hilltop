import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { teachersApi } from '@/api/people'
import { Button } from '@/components/ui/Button'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { applyServerError } from '@/lib/forms'
import type { Teacher, TeacherCreated } from '@/types/domain'

const schema = z.object({
  name: z.string().trim().min(2, 'Enter the teacher’s full name'),
  email: z.string().trim().min(1, 'Enter an email address').email('Enter a valid email address'),
  status: z.enum(['active', 'inactive']),
})
type Values = z.infer<typeof schema>

const isCreated = (r: Teacher | TeacherCreated): r is TeacherCreated => 'temporaryPassword' in r

export function TeacherFormDialog({ teacher, onClose, onCreated }: { teacher: Teacher | null; onClose: () => void; onCreated: (created: TeacherCreated) => void }) {
  const qc = useQueryClient()
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: teacher?.name ?? '', email: teacher?.email ?? '', status: teacher?.status ?? 'active' },
  })
  const save = useMutation({
    mutationFn: (v: Values) => (teacher ? teachersApi.update(teacher.id, v) : teachersApi.create(v)),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['teachers'] })
      if (isCreated(result)) return onCreated(result) // the page shows the password once
      toast.success('Teacher updated')
      onClose()
    },
    onError: (e) => setFormError(applyServerError(e, setError)),
  })
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={teacher ? 'Edit teacher' : 'Add teacher'}>
      <form onSubmit={handleSubmit((v) => (setFormError(null), save.mutate(v)))} noValidate className="space-y-4">
        <FormError message={formError} />
        <Field id="teacher-name" label="Full name" error={errors.name?.message}>
          {(a) => <input {...a} className={inputClass} autoFocus autoComplete="off" {...register('name')} />}
        </Field>
        <Field id="teacher-email" label="Email address" error={errors.email?.message} hint="The teacher logs in with this email.">
          {(a) => <input {...a} type="email" className={inputClass} autoComplete="off" {...register('email')} />}
        </Field>
        {teacher && (
          <Field id="teacher-status" label="Status" hint="Inactive teachers can’t log in.">
            {(a) => (
              <select {...a} className={inputClass} {...register('status')}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            )}
          </Field>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{teacher ? 'Save changes' : 'Add teacher'}</Button>
        </div>
      </form>
    </Modal>
  )
}
