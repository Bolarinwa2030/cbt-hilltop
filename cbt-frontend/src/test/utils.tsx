import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { SESSION_KEY } from '@/mocks/demoAccounts'

/** Renders a screen the way the app does, signed in as the given demo user. */
export function renderScreen(ui: ReactElement, { path = '/', userId = 'u-admin' } = {}) {
  sessionStorage.setItem(SESSION_KEY, userId)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>,
  )
}

/** Toasts from earlier tests can still be in the toast library's store, so allow more than one match. */
export async function expectToast(text: string | RegExp) {
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0)
}
