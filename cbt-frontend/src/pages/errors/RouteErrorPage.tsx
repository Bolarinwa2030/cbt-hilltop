import { useRouteError } from 'react-router-dom'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Shown instead of a blank screen if a page crashes or its code fails to load (for example, the connection dropped). */
export function RouteErrorPage() {
  usePageTitle('Something went wrong')
  const error = useRouteError()
  console.error(error) // for whoever is debugging; people see the friendly message below
  return (
    <main id="main" className="grid min-h-dvh place-items-center p-6">
      <div role="alert" className="max-w-md text-center">
        <h1 className="text-2xl font-bold tracking-tight text-brand-900">Something went wrong</h1>
        <p className="mt-2 text-muted">This page couldn’t load. Check your connection and try again. If you’re in the middle of an exam, your answers are safe and your time is still counting.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-brand-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Reload the page</button>
          <a href="/" className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50">Go to my dashboard</a>
        </div>
      </div>
    </main>
  )
}
