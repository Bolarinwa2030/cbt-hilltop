import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderScreen } from '@/test/utils'
import { ClassesPage } from './ClassesPage'

describe('ClassesPage', () => {
  it('adds a class, rejecting a duplicate name first', async () => {
    renderScreen(<ClassesPage />, { path: '/admin/classes' })
    await screen.findByRole('cell', { name: 'JSS 1A' })
    await userEvent.click(screen.getByRole('button', { name: /add class/i }))
    const dialog = await screen.findByRole('dialog')

    await userEvent.type(within(dialog).getByLabelText('Class name'), 'jss 1a')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add class' }))
    expect(await within(dialog).findByText('This class already exists.')).toBeInTheDocument()

    await userEvent.clear(within(dialog).getByLabelText('Class name'))
    await userEvent.type(within(dialog).getByLabelText('Class name'), 'JSS 3A')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add class' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('cell', { name: 'JSS 3A' })).toBeInTheDocument()
  })

  it('explains why a class with students can’t be deleted', async () => {
    renderScreen(<ClassesPage />, { path: '/admin/classes' })
    await userEvent.click(await screen.findByRole('button', { name: 'Delete SS 3 Science' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete class' }))
    expect(await screen.findByText('Move or remove the students in this class first.')).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'SS 3 Science' })).toBeInTheDocument()
  })
})
