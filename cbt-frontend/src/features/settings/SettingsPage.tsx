import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { settingsApi } from '@/api/settings'
import { Button } from '@/components/ui/Button'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/misc'
import { applyServerError } from '@/lib/forms'
import { TERMS, type SchoolSettings } from '@/types/domain'

const schema = z.object({
  schoolName: z.string().trim().min(1, 'Enter the school’s name'),
  motto: z.string().trim(),
  session: z.string().trim().refine((v) => {
    const m = /^(\d{4})\/(\d{4})$/.exec(v)
    return !!m && Number(m[2]) === Number(m[1]) + 1
  }, 'Use the form 2026/2027, with consecutive years'),
  term: z.enum(TERMS, { error: 'Choose a term' }),
  requireStudentPasswordChange: z.boolean(),
})

export function SettingsPage() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get })
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty } } = useForm<SchoolSettings>({
    resolver: zodResolver(schema),
    defaultValues: { schoolName: '', motto: '', session: '', term: 'First term', requireStudentPasswordChange: false },
  })
  useEffect(() => { if (data) reset(data) }, [data, reset])

  const save = useMutation({
    mutationFn: settingsApi.update,
    onSuccess: (saved) => { qc.setQueryData(['settings'], saved); reset(saved); toast.success('Settings saved') },
    onError: (e) => setFormError(applyServerError(e, setError)),
  })

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Settings" description="The school’s details and the current academic session and term." />
      <form onSubmit={handleSubmit((v) => (setFormError(null), save.mutate(v)))} noValidate className="space-y-5 rounded-xl border border-line bg-white p-6">
        <FormError message={formError} />
        <Field id="school-name" label="School name" error={errors.schoolName?.message}>{(a) => <input {...a} className={inputClass} {...register('schoolName')} />}</Field>
        <Field id="school-motto" label="Motto (optional)" error={errors.motto?.message}>{(a) => <input {...a} className={inputClass} {...register('motto')} />}</Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="school-session" label="Academic session" error={errors.session?.message} hint="For example 2026/2027">{(a) => <input {...a} className={inputClass} {...register('session')} />}</Field>
          <Field id="school-term" label="Current term" error={errors.term?.message}>
            {(a) => <select {...a} className={inputClass} {...register('term')}>{TERMS.map((t) => <option key={t}>{t}</option>)}</select>}
          </Field>
        </div>
        <div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-900)]" {...register('requireStudentPasswordChange')} />
            <span><span className="font-medium">Make students choose a new password the first time they log in</span><br /><span className="text-muted">Off by default. A student’s password starts as their surname. Turn this on if you’d rather they set their own.</span></span>
          </label>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={!isDirty} loading={save.isPending}>Save settings</Button></div>
      </form>
    </div>
  )
}
