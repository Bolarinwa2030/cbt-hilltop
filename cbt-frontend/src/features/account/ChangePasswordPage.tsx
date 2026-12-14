import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { authApi } from '@/api/auth'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { Field, FormError, inputClass } from '@/components/ui/Field'
import { useAuth } from '@/features/auth/AuthProvider'
import { usePageTitle } from '@/hooks/usePageTitle'
import { applyServerError } from '@/lib/forms'
import { roleHome } from '@/routes/paths'

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'Use at least 8 characters'),
    confirmPassword: z.string().min(1, 'Type the new password again'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'The two passwords don’t match' })
type Values = z.infer<typeof schema>

/** Used both for the forced first-login change and for changing it later from the user menu. */
export function ChangePasswordPage() {
  const { user, logout, updateUser } = useAuth()
  const navigate = useNavigate()
  const forced = !!user?.mustChangePassword
  usePageTitle(forced ? 'Choose a new password' : 'Change password')
  const [show, setShow] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, setError, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) })

  const save = useMutation({
    mutationFn: (v: Values) => authApi.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: (updated) => {
      updateUser(updated)
      toast.success('Password changed')
      navigate(roleHome[updated.role], { replace: true })
    },
    onError: (e) => setFormError(applyServerError(e, setError)),
  })
  const type = show ? 'text' : 'password'

  return (
    <main id="main" className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm">
        <Logo className="mb-8" />
        <h1 className="text-2xl font-bold tracking-tight text-brand-900">{forced ? 'Choose a new password' : 'Change password'}</h1>
        <p className="mt-1 text-sm text-muted">
          {forced ? 'Before you continue, replace the password you were given with one only you know.' : 'Enter your current password, then choose a new one.'}
          {user?.role === 'student' && ' It can’t be your surname.'}
        </p>
        <form onSubmit={handleSubmit((v) => (setFormError(null), save.mutate(v)))} noValidate className="mt-6 space-y-4">
          <FormError message={formError} />
          <Field id="current-password" label={forced ? 'Password you were given' : 'Current password'} error={errors.currentPassword?.message}>
            {(a) => <input {...a} type={type} autoComplete="current-password" className={inputClass} {...register('currentPassword')} />}
          </Field>
          <Field id="new-password" label="New password" error={errors.newPassword?.message} hint="At least 8 characters.">
            {(a) => <input {...a} type={type} autoComplete="new-password" className={inputClass} {...register('newPassword')} />}
          </Field>
          <Field id="confirm-password" label="Type the new password again" error={errors.confirmPassword?.message}>
            {(a) => <input {...a} type={type} autoComplete="new-password" className={inputClass} {...register('confirmPassword')} />}
          </Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-4 accent-[var(--color-brand-900)]" /> Show passwords</label>
          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" loading={save.isPending}>Save password</Button>
            {forced
              ? <Button variant="ghost" onClick={async () => { await logout(); navigate('/login', { replace: true }) }}>Log out</Button>
              : <Link to={user ? roleHome[user.role] : '/'} className="text-sm font-semibold text-brand-700 underline">Cancel</Link>}
          </div>
        </form>
      </div>
    </main>
  )
}
