import { screen, waitFor } from '@testing-library/react'
import { renderScreen } from '@/test/utils'
import { AdminDashboard } from './AdminDashboard'
import { TeacherDashboard } from './TeacherDashboard'

// The number arrives after the card does, so wait for it rather than reading the placeholder.
async function expectCard(name: RegExp, value: string) {
  const link = await screen.findByRole('link', { name })
  await waitFor(() => expect(link).toHaveTextContent(value))
}

describe('dashboards', () => {
  it('shows the administrator what needs attention', async () => {
    renderScreen(<AdminDashboard />, { userId: 'u-admin' })
    expect(await screen.findByRole('heading', { name: 'Hello, Amaka' })).toBeInTheDocument()
    expect(await screen.findByRole('status')).toHaveTextContent('1 exam is waiting for your approval')
    await expectCard(/Awaiting approval/, '1')
    await expectCard(/Exams open now/, '1')
    await expectCard(/Exams coming up/, '0')
    await expectCard(/Active students/, '27')
    await expectCard(/Teachers/, '2')
  })

  it('shows a teacher only their own numbers', async () => {
    renderScreen(<TeacherDashboard />, { userId: 'u-teacher' })
    await expectCard(/My questions/, '16')
    await expectCard(/My exams/, '2')
    await expectCard(/Open now/, '1')
    expect(await screen.findByText('Nothing has closed yet')).toBeInTheDocument()
  })

  it('lists a teacher’s recently closed exams with how many submitted', async () => {
    renderScreen(<TeacherDashboard />, { userId: 'u-teacher2' })
    const link = await screen.findByRole('link', { name: 'SS 3 Biology Test 1' })
    expect(link.closest('li')).toHaveTextContent('9 submitted')
    expect(link).toHaveAttribute('href', '/teacher/results/e-bio-past')
  })
})
