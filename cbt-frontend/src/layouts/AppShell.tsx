import * as Dialog from '@radix-ui/react-dialog'
import { useQuery } from '@tanstack/react-query'
import { Menu, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { settingsApi } from '@/api/settings'
import { workspaceLabel } from '@/config/nav'
import { useAuth } from '@/features/auth/AuthProvider'
import { useFocusHeadingOnNavigate } from '@/hooks/useFocusHeadingOnNavigate'
import { Sidebar } from './Sidebar'
import { UserMenu } from './UserMenu'

/** Admin and teacher layout: fixed sidebar on desktop, a modal menu on phones. */
export function AppShell() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  useFocusHeadingOnNavigate()
  const settings = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get, staleTime: 5 * 60_000 }).data
  const [open, setOpen] = useState(false)
  const leavingPage = useRef(false)
  const [seenPath, setSeenPath] = useState(pathname)
  if (pathname !== seenPath) {
    setSeenPath(pathname)
    setOpen(false) // any navigation (link, back button) closes the menu
  }
  const onCloseAutoFocus = (event: Event) => {
    // Closing with Esc or the close button returns focus to the menu button. Closing because the person chose a
    // page must not: focus belongs on the new page's heading instead.
    if (leavingPage.current) event.preventDefault()
    leavingPage.current = false
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg">
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-white lg:block">
        <Sidebar />
      </aside>

      {/* The phone menu is a real modal: focus stays inside it, Esc closes it, and focus returns to the button that opened it. */}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-brand-900/40 lg:hidden" />
          <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus} className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white shadow-xl lg:hidden">
            <Dialog.Title className="sr-only">Navigation menu</Dialog.Title>
            <Dialog.Close aria-label="Close menu" className="absolute right-3 top-4 grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-50">
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
            <Sidebar onNavigate={() => { leavingPage.current = true; setOpen(false) }} />
          </Dialog.Content>
        </Dialog.Portal>

        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center gap-3">
              <Dialog.Trigger asChild>
                <button type="button" aria-label="Open menu" className="grid size-9 place-items-center rounded-lg text-brand-900 hover:bg-brand-50 lg:hidden">
                  <Menu className="size-5" aria-hidden="true" />
                </button>
              </Dialog.Trigger>
              <span className="text-sm font-medium text-muted">
                {user ? workspaceLabel[user.role] : ''}
                {settings && <span className="hidden sm:inline"> · {settings.session} · {settings.term}</span>}
              </span>
            </div>
            <UserMenu />
          </header>
          <main id="main" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>
        </div>
      </Dialog.Root>
    </div>
  )
}
