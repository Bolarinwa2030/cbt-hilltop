import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { studentsApi } from '@/api/people'
import { Button } from '@/components/ui/Button'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { applyServerError } from '@/lib/forms'
import type { Student, StudentInput } from '@/types/domain'
import { useClasses } from '../catalog/hooks'

const schema = z.object({
  surname: z.string().trim().min(2, 'Enter the surname'),
  firstName: z.string().trim().min(2, 'Enter the first name'),
  email: z.string().trim().refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Enter a valid email address'),
  classId: z.string().min(1, 'Choose a class'),
  gender: z.string().min(1, 'Choose a gender'),
  status: z.enum(['active', 'inactive']),
  parentName: z.string().trim().optional(),
  parentPhone: z.string().trim().refine((v) => !v || /^[+\d][\d\s-]{6,}$/.test(v), 'Enter a valid phone number').optional(),
})
type Values = z.infer<typeof schema>

export function StudentFormDialog({ student, onClose }: { student: Student | null; onClose: () => void }) {
  const qc = useQueryClient()
  const classes = useClasses()
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      surname: student?.surname ?? '', firstName: student?.firstName ?? '', email: student?.email ?? '', classId: student?.classId ?? '', gender: student?.gender ?? '',
      status: student?.status ?? 'active', parentName: student?.parentName ?? '', parentPhone: student?.parentPhone ?? '',
    },
  })

  const save = useMutation({
    mutationFn: (v: Values) => {
      const input = { ...v, gender: v.gender as StudentInput['gender'] }
      return student ? studentsApi.update(student.id, input) : studentsApi.create(input)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['students'] })
      qc.invalidateQueries({ queryKey: ['classes'] })
      toast.success(student ? 'Student updated' : 'Student registered')
      onClose()
    },
    onError: (e) => setFormError(applyServerError(e, setError)),
  })

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={student ? 'Edit student' : 'Register student'}
      description={student ? student.admissionNo : 'An admission number is created automatically. The student’s password starts as their surname.'}
    >
      <form onSubmit={handleSubmit((v) => (setFormError(null), save.mutate(v)))} noValidate className="space-y-4">
        <FormError message={formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="student-surname" label="Surname" error={errors.surname?.message} hint="Also the student’s first password.">
            {(a) => <input {...a} className={inputClass} autoFocus autoComplete="off" {...register('surname')} />}
          </Field>
          <Field id="student-firstname" label="First name" error={errors.firstName?.message}>
            {(a) => <input {...a} className={inputClass} autoComplete="off" {...register('firstName')} />}
          </Field>
        </div>
        <Field id="student-email" label="Email address (optional)" error={errors.email?.message} hint="Students log in with their admission number, so this isn’t needed.">
          {(a) => <input {...a} type="email" className={inputClass} autoComplete="off" {...register('email')} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="student-class" label="Class" error={errors.classId?.message}>
            {(a) => (
              <select {...a} className={inputClass} {...register('classId')}>
                <option value="">Choose a class</option>
                {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </Field>
          <Field id="student-gender" label="Gender" error={errors.gender?.message}>
            {(a) => (
              <select {...a} className={inputClass} {...register('gender')}>
                <option value="">Choose gender</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            )}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="student-parent" label="Parent or guardian (optional)" error={errors.parentName?.message}>
            {(a) => <input {...a} className={inputClass} autoComplete="off" {...register('parentName')} />}
          </Field>
          <Field id="student-phone" label="Parent phone (optional)" error={errors.parentPhone?.message}>
            {(a) => <input {...a} type="tel" className={inputClass} autoComplete="off" {...register('parentPhone')} />}
          </Field>
        </div>
        {student && (
          <Field id="student-status" label="Status" hint="Inactive students can’t be assigned new exams.">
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
          <Button type="submit" loading={save.isPending}>{student ? 'Save changes' : 'Register student'}</Button>
        </div>
      </form>
    </Modal>
  )
}
