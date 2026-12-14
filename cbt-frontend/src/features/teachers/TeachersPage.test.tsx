import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { authApi } from '@/api/auth'
import { renderScreen } from '@/test/utils'
import { TeachersPage } from './TeachersPage'

describe('TeachersPage', () => {
  it('shows each teacher with what they teach', async () => {
    renderScreen(<TeachersPage />, { path: '/admin/teachers' })
    const row = (await screen.findByRole('cell', { name: /Tunde Adeyemi/ })).closest('tr')!
    expect(within(row).getByText('Mathematics · SS 3 Science')).toBeInTheDocument()
  })

  it('adds an assignment and shows it on the row', async () => {
    renderScreen(<TeachersPage />, { path: '/admin/teachers' })
    await userEvent.click(await screen.findByRole('button', { name: 'Assign classes and subjects to Grace Nwosu' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add assignment' }))

    // an empty row can't be saved
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save assignments' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/Choose a class and a subject/)

    await userEvent.selectOptions(within(dialog).getByLabelText('Class', { selector: '#as-class-3' }), 'JSS 2A')
    await userEvent.selectOptions(within(dialog).getByLabelText('Subject', { selector: '#as-subject-3' }), 'Basic Science')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save assignments' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const row = screen.getByRole('cell', { name: /Grace Nwosu/ }).closest('tr')!
    expect(await within(row).findByText('+1 more')).toBeInTheDocument()
  })

  it('refuses a duplicate assignment', async () => {
    renderScreen(<TeachersPage />, { path: '/admin/teachers' })
    await userEvent.click(await screen.findByRole('button', { name: 'Assign classes and subjects to Tunde Adeyemi' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add assignment' }))
    await userEvent.selectOptions(within(dialog).getByLabelText('Class', { selector: '#as-class-2' }), 'SS 3 Science')
    await userEvent.selectOptions(within(dialog).getByLabelText('Subject', { selector: '#as-subject-2' }), 'Mathematics')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save assignments' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/appears twice/)
  })

  it('shows a new teacher’s temporary password once, and it works', async () => {
    renderScreen(<TeachersPage />, { path: '/admin/teachers' })
    await userEvent.click(await screen.findByRole('button', { name: /add teacher/i }))
    const form = await screen.findByRole('dialog', { name: 'Add teacher' })
    await userEvent.type(within(form).getByLabelText('Full name'), 'Ngozi Okeke')
    await userEvent.type(within(form).getByLabelText('Email address'), 'ngozi.okeke@hilltop.test')
    await userEvent.click(within(form).getByRole('button', { name: 'Add teacher' }))

    const dialog = await screen.findByRole('dialog', { name: 'Temporary password' })
    const password = within(dialog).getByLabelText('Temporary password').textContent!
    expect(password).toMatch(/^[A-Za-z0-9]{10}$/)
    expect(within(dialog).getByText('ngozi.okeke@hilltop.test')).toBeInTheDocument()
    expect(within(dialog).getByText(/only time you’ll see this password/)).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'I’ve passed it on' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText(password)).not.toBeInTheDocument() // gone for good
    expect(await screen.findByRole('cell', { name: /Ngozi Okeke/ })).toBeInTheDocument()

    const user = await authApi.login({ identifier: 'ngozi.okeke@hilltop.test', password })
    expect(user.mustChangePassword).toBe(true)
  })

  it('resets a teacher’s password, shows the new one once, and the old one stops working', async () => {
    renderScreen(<TeachersPage />, { path: '/admin/teachers' })
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for Tunde Adeyemi' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Reset password' }))

    const dialog = await screen.findByRole('dialog', { name: 'Temporary password' })
    const password = within(dialog).getByLabelText('Temporary password').textContent!
    await userEvent.click(within(dialog).getByRole('button', { name: 'I’ve passed it on' }))

    await expect(authApi.login({ identifier: 'teacher@hilltop.test', password: 'password123' })).rejects.toMatchObject({ status: 401 })
    await expect(authApi.login({ identifier: 'teacher@hilltop.test', password })).resolves.toMatchObject({ mustChangePassword: true })
  })

  it('refuses a teacher email that is already used', async () => {
    renderScreen(<TeachersPage />, { path: '/admin/teachers' })
    await userEvent.click(await screen.findByRole('button', { name: /add teacher/i }))
    const form = await screen.findByRole('dialog', { name: 'Add teacher' })
    await userEvent.type(within(form).getByLabelText('Full name'), 'Someone Else')
    await userEvent.type(within(form).getByLabelText('Email address'), 'teacher@hilltop.test')
    await userEvent.click(within(form).getByRole('button', { name: 'Add teacher' }))
    expect(await within(form).findByText('This email is already in use.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Temporary password' })).not.toBeInTheDocument()
  })
})
