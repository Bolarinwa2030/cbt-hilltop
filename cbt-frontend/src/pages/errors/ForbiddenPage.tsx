import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { usePageTitle } from '@/hooks/usePageTitle'
import { paths, roleHome } from '@/routes/paths'

export function ForbiddenPage() {
  usePageTitle('No access')
  const { user } = useAuth()
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-bold tracking-tight text-brand-900">You don’t have access to this page</h1>
        <p className="mt-2 text-muted">Your account doesn’t include this area. If you think it should, ask the school administrator.</p>
        <Link to={user ? roleHome[user.role] : paths.login} className="mt-6 inline-flex rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
          Back to my dashboard
        </Link>
      </div>
    </div>
  )
}
