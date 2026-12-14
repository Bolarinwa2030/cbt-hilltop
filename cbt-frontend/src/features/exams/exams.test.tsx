import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { SESSION_KEY } from '@/mocks/demoAccounts'
import { expectToast, renderScreen } from '@/test/utils'
import { ApprovalsPage } from './ApprovalsPage'
import { ExamDetail, ExamReviewPage } from './ExamDetail'
import { ExamEditorPage } from './ExamEditorPage'
import { ExamsPage } from './ExamsPage'
import { SchedulePage } from './SchedulePage'

const teacherRoutes = (
  <Routes>
    <Route path="/teacher/exams" element={<ExamsPage />} />
    <Route path="/teacher/exams/new" element={<ExamEditorPage />} />
    <Route path="/teacher/exams/:examId" element={<ExamEditorPage />} />
  </Routes>
)
const adminRoutes = (
  <Routes>
    <Route path="/admin/approvals" element={<ApprovalsPage />} />
    <Route path="/admin/exams" element={<ExamsPage />} />
    <Route path="/admin/exams/:examId" element={<ExamReviewPage />} />
  </Routes>
)

describe('teacher builds an exam', () => {
  it('lists only their own exams with status', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher', path: '/teacher/exams' })
    expect(await screen.findByText('Showing 1–2 of 2')).toBeInTheDocument()
    const row = screen.getByRole('link', { name: 'JSS 2 Basic Science Test' }).closest('tr')!
    expect(within(row).getByText('Draft')).toBeInTheDocument()
    expect(screen.queryByText('SS 2 English Language CA')).not.toBeInTheDocument()
  })

  it('shows what is wrong before anything is sent', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher', path: '/teacher/exams/new' })
    await userEvent.click(await screen.findByRole('button', { name: 'Send for approval' }))
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument()
    expect(screen.getByText('Choose a subject and class.')).toBeInTheDocument()
    expect(screen.getByText('Choose when the exam opens.')).toBeInTheDocument()
  })

  it('refuses a window shorter than the duration', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher', path: '/teacher/exams/new' })
    await userEvent.type(await screen.findByLabelText('Title'), 'Quick test')
    fireEvent.change(screen.getByLabelText('Opens'), { target: { value: '2030-01-01T09:00' } })
    fireEvent.change(screen.getByLabelText('Closes'), { target: { value: '2030-01-01T09:10' } })
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }))
    expect(await screen.findByText('The window is shorter than the exam duration.')).toBeInTheDocument()
  })

  it('picks questions at random, sums the marks, and sends the exam for approval', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher', path: '/teacher/exams/new' })
    await userEvent.type(await screen.findByLabelText('Title'), 'Algebra check')
    await userEvent.selectOptions(screen.getByLabelText('Subject and class'), 'Mathematics · SS 3 Science')
    fireEvent.change(screen.getByLabelText('Opens'), { target: { value: '2030-01-01T09:00' } })
    fireEvent.change(screen.getByLabelText('Closes'), { target: { value: '2030-01-02T09:00' } })
    fireEvent.change(screen.getByLabelText('Marks per question'), { target: { value: '2' } })

    await screen.findByText(/of 12 selected/)
    fireEvent.change(screen.getByLabelText('Number of questions to pick at random'), { target: { value: '5' } })
    await userEvent.click(screen.getByRole('button', { name: /pick at random/i }))
    expect(await screen.findByText('5', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText(/10 marks in total/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }))
    await expectToast('Sent to the administrator for approval')
    const row = (await screen.findByRole('link', { name: 'Algebra check' })).closest('tr')!
    expect(within(row).getByText('Awaiting approval')).toBeInTheDocument()
  })

  it('needs at least one question before sending for approval', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher', path: '/teacher/exams/e-bsc-test' })
    await screen.findByDisplayValue('JSS 2 Basic Science Test')
    await screen.findByText(/of 4 selected/)
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }))
    expect(await screen.findByText('Choose at least one question before sending for approval.')).toBeInTheDocument()
  })

  it('opens a pending exam read-only', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher2', path: '/teacher/exams/e-eng-ca' })
    expect(await screen.findByText(/Waiting for the administrator/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send for approval' })).not.toBeInTheDocument()
  })

  it('shows the administrator’s note on a rejected exam, and lets the teacher fix it', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher2', path: '/teacher/exams/e-bio-quiz' })
    expect(await screen.findByText('The administrator asked for changes')).toBeInTheDocument()
    expect(screen.getByText(/could be read two ways/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeInTheDocument()
  })

  it('warns that editing an approved exam sends it back for approval', async () => {
    // approve first, as admin
    renderScreen(adminRoutes, { path: '/admin/exams/e-eng-ca' })
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await expectToast(/Exam approved/)
    cleanup()

    renderScreen(teacherRoutes, { userId: 'u-teacher2', path: '/teacher/exams/e-eng-ca' })
    expect(await screen.findByText(/If you save changes, it goes back to the administrator/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await expectToast(/back with the administrator for approval/)
  })

  it('does not let a teacher see another teacher’s exam', async () => {
    renderScreen(teacherRoutes, { userId: 'u-teacher', path: '/teacher/exams/e-eng-ca' })
    expect(await screen.findByText('We couldn’t find that exam')).toBeInTheDocument()
  })
})

describe('admin reviews exams', () => {
  it('lists what is waiting and opens it with answers visible', async () => {
    renderScreen(adminRoutes, { path: '/admin/approvals' })
    const row = (await screen.findByText('SS 2 English Language CA')).closest('tr')!
    await userEvent.click(within(row).getByRole('link', { name: /Review/ }))
    expect(await screen.findByText('Questions and answers')).toBeInTheDocument()
    expect(screen.getAllByText('Correct answer')).toHaveLength(4)
  })

  it('approves an exam and takes it off the queue', async () => {
    renderScreen(adminRoutes, { path: '/admin/exams/e-eng-ca' })
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await expectToast(/Exam approved/)
    expect(await screen.findByText('Scheduled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('needs a reason to send an exam back, then records it', async () => {
    renderScreen(adminRoutes, { path: '/admin/exams/e-eng-ca' })
    await userEvent.click(await screen.findByRole('button', { name: 'Request changes' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back' }))
    expect(await within(dialog).findByText('Tell the teacher what to change.')).toBeInTheDocument()

    await userEvent.type(within(dialog).getByLabelText('What needs to change?'), 'Question 2 has two right answers.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Question 2 has two right answers.')).toBeInTheDocument()

    sessionStorage.setItem(SESSION_KEY, 'u-teacher2')
    cleanup()
    renderScreen(teacherRoutes, { userId: 'u-teacher2', path: '/teacher/exams/e-eng-ca' })
    expect(await screen.findByText('Question 2 has two right answers.')).toBeInTheDocument()
  })

  it('shows an empty queue when nothing is pending', async () => {
    renderScreen(adminRoutes, { path: '/admin/exams/e-eng-ca' })
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await expectToast(/Exam approved/)
    cleanup()
    renderScreen(adminRoutes, { path: '/admin/approvals' })
    expect(await screen.findByText('Nothing is waiting for approval')).toBeInTheDocument()
  })

  it('groups the schedule by open, upcoming and past', async () => {
    renderScreen(<SchedulePage />, { path: '/admin/schedule' })
    const open = (await screen.findByRole('heading', { name: 'Open now' })).closest('section')!
    expect(await within(open).findByText('SS 3 Mathematics Mock')).toBeInTheDocument()
    const past = screen.getByRole('heading', { name: 'Past' }).closest('section')!
    expect(await within(past).findByText('SS 3 Biology Test 1')).toBeInTheDocument()
  })

  it('exposes the detail view to a teacher whose exam has closed, without edit controls', async () => {
    renderScreen(<ExamDetail examId="e-bio-past" />, { userId: 'u-teacher2' })
    expect(await screen.findByText('This exam has opened, so it can no longer be edited.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })
})
