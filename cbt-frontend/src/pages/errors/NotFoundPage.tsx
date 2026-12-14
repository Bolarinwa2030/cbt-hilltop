import { Link } from 'react-router-dom'
import { usePageTitle } from '@/hooks/usePageTitle'

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-bold tracking-tight text-brand-900">We can’t find that page</h1>
        <p className="mt-2 text-muted">The link may be wrong or the page may have moved.</p>
        <Link to="/" className="mt-6 inline-flex rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
          Go to my dashboard
        </Link>
      </div>
    </div>
  )
}
