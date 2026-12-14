import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { authApi } from '@/api/auth'
import { teachersApi } from '@/api/people'
import { settingsApi } from '@/api/settings'
import { SESSION_KEY } from '@/mocks/demoAccounts'
import { RequireAuth, RequireRole } from '@/routes/guards'
import { expectToast, renderScreen } from '@/test/utils'
import { ChangePasswordPage } from './ChangePasswordPage'

const routes = (
  <Routes>
    <Route element={<RequireAuth />}>
      <Route path="/account/password" element={<ChangePasswordPage />} />
      <Route element={<RequireRole roles={['teacher']} />}><Route path="/teacher" element={<h1>Teacher area</h1>} /></Route>
      <Route element={<RequireRole roles={['student']} />}><Route path="/student" element={<h1>Student area</h1>} /></Route>
    </Route>
  </Routes>
)

async function teacherWithTemporaryPassword() {
  sessionStorage.setItem(SESSION_KEY, 'u-admin')
  const created = await teachersApi.create({ name: 'Ngozi Test', email: 'ngozi@hilltop.test' })
  return created
}
const fill = async (current: string, next: string, again = next) => {
  await userEvent.type(screen.getByLabelText(/password you were given|current password/i), current)
  await userEvent.type(screen.getByLabelText('New password'), next)
  await userEvent.type(screen.getByLabelText('Type the new password again'), again)
}

describe('first login with a temporary password', () => {
  it('sends the teacher to choose a new password before anything else', async () => {
    const t = await teacherWithTemporaryPassword()
    renderScreen(routes, { userId: t.id, path: '/teacher' })
    expect(await screen.findByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()
    expect(screen.queryByText('Teacher area')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancel' })).not.toBeInTheDocument()
  })

  it('shows what is wrong, keeps the person signed in, then lets them through', async () => {
    const t = await teacherWithTemporaryPassword()
    renderScreen(routes, { userId: t.id, path: '/teacher' })
    await screen.findByRole('heading', { name: 'Choose a new password' })

    await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByText('Enter your current password')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument()

    await fill('not-the-one', 'a-good-secret-1', 'a-different-1')
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByText('The two passwords don’t match')).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Type the new password again'))
    await userEvent.type(screen.getByLabelText('Type the new password again'), 'a-good-secret-1')
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByText('That isn’t your current password.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument() // still here, still signed in

    await userEvent.clear(screen.getByLabelText('Password you were given'))
    await userEvent.type(screen.getByLabelText('Password you were given'), t.temporaryPassword)
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByRole('heading', { name: 'Teacher area' })).toBeInTheDocument()
    await expectToast('Password changed')
    expect((await authApi.me())?.mustChangePassword).toBe(false)
  })

  it('can show the passwords being typed', async () => {
    const t = await teacherWithTemporaryPassword()
    renderScreen(routes, { userId: t.id, path: '/account/password' })
    const field = await screen.findByLabelText('New password')
    expect(field).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByLabelText('Show passwords'))
    expect(field).toHaveAttribute('type', 'text')
  })
})

describe('changing a password later', () => {
  it('is optional, so there is a way out', async () => {
    renderScreen(routes, { userId: 'u-teacher', path: '/account/password' })
    expect(await screen.findByRole('heading', { name: 'Change password' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/teacher')
  })

  it('works for a teacher', async () => {
    renderScreen(routes, { userId: 'u-teacher', path: '/account/password' })
    await screen.findByRole('heading', { name: 'Change password' })
    await fill('password123', 'my-new-secret-9')
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByRole('heading', { name: 'Teacher area' })).toBeInTheDocument()
    await expect(authApi.login({ identifier: 'teacher@hilltop.test', password: 'my-new-secret-9' })).resolves.toMatchObject({ role: 'teacher' })
  })
})

describe('students and the first-login setting', () => {
  it('lets a student straight in while the setting is off', async () => {
    renderScreen(routes, { userId: 'u-student', path: '/student' })
    expect(await screen.findByRole('heading', { name: 'Student area' })).toBeInTheDocument()
  })

  it('asks a student to choose their own password when the setting is on, and refuses their surname', async () => {
    sessionStorage.setItem(SESSION_KEY, 'u-admin')
    await settingsApi.update({ ...(await settingsApi.get()), requireStudentPasswordChange: true })
    cleanup()
    renderScreen(routes, { userId: 'u-student', path: '/student' })
    expect(await screen.findByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()
    expect(screen.getByText(/can’t be your surname/)).toBeInTheDocument()

    await fill('Bello', 'blue-kite-42')
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
    expect(await screen.findByRole('heading', { name: 'Student area' })).toBeInTheDocument()
    await waitFor(async () => expect((await authApi.me())?.mustChangePassword).toBe(false))
  })
})
