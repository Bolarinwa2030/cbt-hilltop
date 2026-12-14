import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { settingsApi } from '@/api/settings'
import { expectToast, renderScreen } from '@/test/utils'
import { SettingsPage } from './SettingsPage'

describe('SettingsPage', () => {
  it('loads the current settings and only enables Save once something changes', async () => {
    renderScreen(<SettingsPage />, { userId: 'u-admin' })
    expect(await screen.findByDisplayValue('Hilltop Academy')).toBeInTheDocument()
    expect(screen.getByLabelText('Academic session')).toHaveValue('2026/2027')
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled()
  })

  it('rejects a session that is not two consecutive years', async () => {
    renderScreen(<SettingsPage />, { userId: 'u-admin' })
    const session = await screen.findByLabelText('Academic session')
    await userEvent.clear(session)
    await userEvent.type(session, '2026/2028')
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Use the form 2026/2027, with consecutive years')).toBeInTheDocument()
    expect((await settingsApi.get()).session).toBe('2026/2027') // nothing was saved
  })

  it('saves a new term', async () => {
    renderScreen(<SettingsPage />, { userId: 'u-admin' })
    await userEvent.selectOptions(await screen.findByLabelText('Current term'), 'Second term')
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    await expectToast('Settings saved')
    await waitFor(async () => expect((await settingsApi.get()).term).toBe('Second term'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled()) // the form settles a moment after the toast
  })

  it('has the first-login option for students off by default, and saves it when turned on', async () => {
    renderScreen(<SettingsPage />, { userId: 'u-admin' })
    const box = await screen.findByLabelText(/Make students choose a new password/)
    expect(box).not.toBeChecked()
    await userEvent.click(box)
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    await expectToast('Settings saved')
    await waitFor(async () => expect((await settingsApi.get()).requireStudentPasswordChange).toBe(true))
  })
})
