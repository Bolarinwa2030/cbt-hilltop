import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/api/http'
import { Logo } from '@/components/Logo'
import { useAuth } from '@/features/auth/AuthProvider'
import { usePageTitle } from '@/hooks/usePageTitle'
import { DEMO_LOGINS } from '@/mocks/demoAccounts'
import { roleHome } from '@/routes/paths'

const schema = z.object({
  identifier: z.string().trim().min(1, 'Enter your admission number or email address'),
  password: z.string().min(1, 'Enter your password'),
})
type FormValues = z.infer<typeof schema>

const inputClass =
  'mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted border-line focus:border-brand-600 aria-[invalid=true]:border-danger-600'

export function LoginPage() {
  usePageTitle('Log in')
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { identifier: '', password: '' } })

  const onSubmit = async (values: FormValues) => {
    setFormError('')
    try {
      const user = await login(values)
      navigate(from && from !== '/' && from.startsWith(roleHome[user.role]) ? from : roleHome[user.role], { replace: true })
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Something went wrong. Try again.')
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-brand-900 p-12 text-white lg:flex">
        <Logo inverted />
        <div>
          <p className="max-w-sm text-4xl font-bold leading-tight tracking-tight">Brain Builders sit their exams here.</p>
          <p className="mt-4 max-w-sm text-brand-200">Hilltop Academy’s computer-based testing portal for teachers, administrators and students.</p>
        </div>
        <p className="text-sm text-brand-200">Having trouble signing in? Contact the school administrator.</p>
      </aside>

      <main className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <h1 className="text-2xl font-bold tracking-tight text-brand-900">Log in</h1>
          <p className="mt-1 text-sm text-muted">Input your login credentials.</p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
            {formError && (
              <div role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-600">
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="identifier" className="text-sm font-medium">Admission number or email</label>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={!!errors.identifier}
                aria-describedby={errors.identifier ? 'identifier-error' : 'identifier-hint'}
                className={inputClass}
                {...register('identifier')}
              />
              {errors.identifier
                ? <p id="identifier-error" className="mt-1 text-sm text-danger-600">{errors.identifier.message}</p>
                : <p id="identifier-hint" className="mt-1 text-sm text-muted">Use information provide by the administrator</p>}
            </div>

            <div>
              <label htmlFor="password" className="text-sm font-medium">Password</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                  className={`${inputClass} pr-11`}
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-[0.4rem] grid size-8 place-items-center rounded-md text-muted hover:bg-brand-50"
                >
                  {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </button>
              </div>
              {errors.password && <p id="password-error" className="mt-1 text-sm text-danger-600">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {isSubmitting ? 'Logging in…' : 'Log in'}
            </button>
          </form>

          {__USE_MOCK__ && (
            <div className="mt-10 rounded-xl border border-dashed border-brand-200 bg-white p-4 text-sm">
              <p className="font-semibold text-brand-900">Demo accounts</p>
              <p className="mt-0.5 text-muted">Running on built-in demo data. Pick one to fill in the form.</p>
              <ul className="mt-3 space-y-1.5">
                {DEMO_LOGINS.map((account) => (
                  <li key={account.identifier}>
                    <button
                      type="button"
                      onClick={() => {
                        setValue('identifier', account.identifier, { shouldValidate: true })
                        setValue('password', account.password, { shouldValidate: true })
                      }}
                      className="w-full rounded-md px-2 py-1.5 text-left hover:bg-brand-50"
                    >
                      <span className="font-medium">{account.role}</span>
                      <span className="text-muted"> – {account.identifier}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
