import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { authApi } from '@/api/auth'
import { SESSION_KEY } from '@/mocks/demoAccounts'
import { expectToast, renderScreen } from '@/test/utils'
import { StudentsPage } from './StudentsPage'

describe('StudentsPage', () => {
  it('lists the first page and paginates', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students' })
    expect(await screen.findByText('Showing 1–10 of 30')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(11) // header + 10
    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(await screen.findByText('Showing 11–20 of 30')).toBeInTheDocument()
  })

  it('searches by name', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students' })
    await screen.findByText('Showing 1–10 of 30')
    await userEvent.type(screen.getByLabelText('Search students'), 'aisha bello')
    await waitFor(() => expect(screen.getByText(/Showing 1–1 of 1/)).toBeInTheDocument())
    expect(screen.getByRole('cell', { name: /Aisha Bello/ })).toBeInTheDocument()
  })

  it('shows an empty state with a way back when nothing matches', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students?search=zzzz' })
    expect(await screen.findByText('No students match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('Showing 1–10 of 30')).toBeInTheDocument()
  })

  it('validates the form, shows the server’s duplicate-email error on the field, then registers', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students' })
    await screen.findByText('Showing 1–10 of 30')
    await userEvent.click(screen.getByRole('button', { name: /register student/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Register student' })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Register student' }))
    expect(await within(dialog).findByText('Enter the surname')).toBeInTheDocument()
    expect(within(dialog).getByText('Enter the first name')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose a class', { selector: 'p' })).toBeInTheDocument()

    await userEvent.type(within(dialog).getByLabelText('Surname'), 'Pupil')
    await userEvent.type(within(dialog).getByLabelText('First name'), 'Test')
    await userEvent.type(within(dialog).getByLabelText('Email address (optional)'), 'student@hilltop.test') // already taken
    await userEvent.selectOptions(within(dialog).getByLabelText('Class'), 'JSS 1A')
    await userEvent.selectOptions(within(dialog).getByLabelText('Gender'), 'Female')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Register student' }))
    expect(await within(dialog).findByText('This email is already in use.')).toBeInTheDocument()

    await userEvent.clear(within(dialog).getByLabelText('Email address (optional)'))
    await userEvent.type(within(dialog).getByLabelText('Email address (optional)'), 'pupil@x.test')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Register student' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Student registered')).toBeInTheDocument()
    expect(await screen.findByText('Showing 1–10 of 31')).toBeInTheDocument()
  })

  it('offers to mark a student inactive when they already have exam records', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students?search=aisha bello' })
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Aisha Bello' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete student' }))

    expect(await screen.findByText('This student has exam records. Mark them inactive instead.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mark inactive' }))
    const row = (await screen.findByRole('cell', { name: /Aisha Bello/ })).closest('tr')!
    expect(await within(row).findByText('Inactive')).toBeInTheDocument()
  })

  it('registers a student with no email, and they can log in with their admission number and surname', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students' })
    await screen.findByText('Showing 1–10 of 30')
    await userEvent.click(screen.getByRole('button', { name: /register student/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Register student' })
    expect(within(dialog).getByText('Also the student’s first password.')).toBeInTheDocument()

    await userEvent.type(within(dialog).getByLabelText('Surname'), 'Okoro')
    await userEvent.type(within(dialog).getByLabelText('First name'), 'Chika')
    await userEvent.selectOptions(within(dialog).getByLabelText('Class'), 'JSS 1A')
    await userEvent.selectOptions(within(dialog).getByLabelText('Gender'), 'Female')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Register student' }))
    await expectToast('Student registered')

    await userEvent.type(await screen.findByLabelText('Search students'), 'Chika Okoro')
    const row = (await screen.findByRole('cell', { name: /Chika Okoro/ })).closest('tr')!
    const admissionNo = within(row).getByText(/^STU\//).textContent!
    sessionStorage.removeItem(SESSION_KEY)
    await expect(authApi.login({ identifier: admissionNo, password: 'okoro' })).resolves.toMatchObject({ name: 'Chika Okoro', role: 'student' })
  })

  it('validates an email only when one is given', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students' })
    await userEvent.click(await screen.findByRole('button', { name: /register student/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Email address (optional)'), 'not-an-email')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Register student' }))
    expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
  })

  it('resets a student’s own password back to their surname', async () => {
    sessionStorage.setItem(SESSION_KEY, 'u-student')
    await authApi.changePassword({ currentPassword: 'Bello', newPassword: 'blue-kite-42' })
    renderScreen(<StudentsPage />, { path: '/admin/students?search=aisha bello' })
    await userEvent.click(await screen.findByRole('button', { name: 'Reset password for Aisha Bello' }))
    const confirm = await screen.findByRole('alertdialog')
    expect(confirm).toHaveTextContent('back to their surname')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Reset password' }))
    await expectToast(/password is now their surname/)

    sessionStorage.removeItem(SESSION_KEY)
    await expect(authApi.login({ identifier: 'STU/2024/001', password: 'blue-kite-42' })).rejects.toMatchObject({ status: 401 })
    await expect(authApi.login({ identifier: 'STU/2024/001', password: 'Bello' })).resolves.toMatchObject({ role: 'student' })
  })

  it('does not ask for an email column in the CSV template', async () => {
    renderScreen(<StudentsPage />, { path: '/admin/students' })
    await userEvent.click(await screen.findByRole('button', { name: /import csv/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Import students from CSV' })
    expect(dialog).toHaveTextContent('their password starts as their surname')
  })
})
