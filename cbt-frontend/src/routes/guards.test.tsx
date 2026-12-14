import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { SESSION_KEY } from '@/mocks/demoAccounts'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RedirectIfAuthed, RequireAuth, RequireRole } from './guards'

const routes = [
  { element: <RedirectIfAuthed />, children: [{ path: '/login', element: <LoginPage /> }] },
  {
    element: <RequireAuth />,
    children: [
      { element: <RequireRole roles={['admin']} />, children: [{ path: '/admin', element: <h1>Admin area</h1> }] },
      { element: <RequireRole roles={['teacher']} />, children: [{ path: '/teacher', element: <h1>Teacher area</h1> }] },
    ],
  },
]

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return router
}

async function signIn(email: string) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Admission number or email'), email)
  await user.type(screen.getByLabelText('Password'), 'password123')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
}

describe('route guards', () => {
  it('sends signed-out visitors to the login screen', async () => {
    const router = renderAt('/admin')
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('returns an admin to the page they asked for after logging in', async () => {
    renderAt('/admin')
    await signIn('admin@hilltop.test')
    expect(await screen.findByRole('heading', { name: 'Admin area' })).toBeInTheDocument()
  })

  it('sends a teacher to their own area instead of an admin page they were bounced from', async () => {
    renderAt('/admin')
    await signIn('teacher@hilltop.test')
    expect(await screen.findByRole('heading', { name: 'Teacher area' })).toBeInTheDocument()
  })

  it('shows "no access" when a signed-in teacher opens an admin page', async () => {
    sessionStorage.setItem(SESSION_KEY, 'u-teacher')
    renderAt('/admin')
    expect(await screen.findByRole('heading', { name: /don’t have access/ })).toBeInTheDocument()
  })

  it('rejects a wrong password', async () => {
    renderAt('/login')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Admission number or email'), 'admin@hilltop.test')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect login details.')
  })
})
