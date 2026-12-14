import { Outlet } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { useFocusHeadingOnNavigate } from '@/hooks/useFocusHeadingOnNavigate'
import { UserMenu } from './UserMenu'

/** Student portal: top bar only. The exam itself renders without any layout. */
export function StudentLayout() {
  useFocusHeadingOnNavigate()
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between border-b border-line bg-white px-4 sm:px-8">
        <Logo subtitle="Student portal" />
        <UserMenu />
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl p-4 sm:p-8">
        <Outlet />
      </main>
    </div>
  )
}
