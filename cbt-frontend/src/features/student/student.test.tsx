import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http as rest } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { studentApi } from '@/api/student'
import { db } from '@/mocks/db'
import { server } from '@/mocks/server'
import { renderScreen } from '@/test/utils'
import { ExamPage } from './exam/ExamPage'
import { InstructionsPage } from './InstructionsPage'
import { StudentDashboard } from './StudentDashboard'
import { SubmittedPage } from './SubmittedPage'

const routes = (
  <Routes>
    <Route path="/student" element={<StudentDashboard />} />
    <Route path="/student/exams/:examId/instructions" element={<InstructionsPage />} />
    <Route path="/student/exams/:examId/take" element={<ExamPage />} />
    <Route path="/student/exams/:examId/submitted" element={<SubmittedPage />} />
  </Routes>
)
const open = (path = '/student') => renderScreen(routes, { userId: 'u-student', path })
const take = async () => {
  open('/student/exams/e-math-mock/take')
  await screen.findByText('Question 1 of 10')
}
const myAttempt = () => db.attempts.find((a) => a.studentId === 'u-student' && a.examId === 'e-math-mock')
const radios = () => screen.getAllByRole('radio')
const NO_SCORE = /score|marks|grade|\d+ ?%|passed|failed/i

describe('dashboard', () => {
  it('groups exams by what the student can do, with no marks anywhere', async () => {
    open()
    const now = (await screen.findByRole('heading', { name: 'Open now' })).closest('section')!
    expect(within(now).getByText('SS 3 Mathematics Mock')).toBeInTheDocument()
    expect(within(now).getByRole('link', { name: /Start exam/ })).toBeInTheDocument()
    const done = screen.getByRole('heading', { name: 'Completed' }).closest('section')!
    expect(within(done).getByText('SS 3 Biology Test 1')).toBeInTheDocument()
    expect(within(done).getByText('Submitted')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(NO_SCORE)
  })

  it('offers to continue an exam that has been started', async () => {
    renderScreen(<div />, { userId: 'u-student' })
    await studentApi.start('e-math-mock')
    cleanup()
    open()
    expect(await screen.findByRole('link', { name: /Continue exam/ })).toBeInTheDocument()
  })

  it('shows an exam that has not opened as coming up, without a start button', async () => {
    db.exams.find((e) => e.id === 'e-math-mock')!.startsAt = new Date(Date.now() + 86_400_000).toISOString()
    open()
    const soon = (await screen.findByRole('heading', { name: 'Coming up' })).closest('section')!
    expect(within(soon).getByText(/Opens/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Start exam/ })).not.toBeInTheDocument()
  })
})

describe('instructions', () => {
  it('makes the student confirm before starting', async () => {
    open('/student/exams/e-math-mock/instructions')
    const start = await screen.findByRole('button', { name: 'Start exam' })
    expect(start).toBeDisabled()
    await userEvent.click(screen.getByLabelText(/I have read and understood/))
    expect(start).toBeEnabled()
    await userEvent.click(start)
    expect(await screen.findByText('Question 1 of 10')).toBeInTheDocument()
  })

  it('does not let a student start an exam that has not opened', async () => {
    db.exams.find((e) => e.id === 'e-math-mock')!.startsAt = new Date(Date.now() + 86_400_000).toISOString()
    open('/student/exams/e-math-mock/instructions')
    expect(await screen.findByText('This exam hasn’t opened yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start exam' })).not.toBeInTheDocument()
    cleanup()
    open('/student/exams/e-math-mock/take')
    expect(await screen.findByText('This exam isn’t open')).toBeInTheDocument()
  })

  it('sends a student who already submitted straight to the confirmation', async () => {
    open('/student/exams/e-bio-past/instructions')
    expect(await screen.findByText('Your exam has been submitted')).toBeInTheDocument()
  })

  it('does not let a student open an exam that is not theirs', async () => {
    open('/student/exams/e-bsc-test/take')
    expect(await screen.findByText('We couldn’t start your exam')).toBeInTheDocument()
  })
})

describe('taking the exam', () => {
  it('shows the question, a running timer, and no answer key', async () => {
    await take()
    expect(radios()).toHaveLength(4)
    expect(screen.getByRole('timer')).toHaveTextContent(/^(30:00|29:5\d)$/)
    expect(document.body.textContent).not.toMatch(/correct/i)
  })

  it('saves each answer, and the palette shows what is answered and flagged', async () => {
    await take()
    await userEvent.click(radios()[1]!)
    await waitFor(() => expect(Object.keys(myAttempt()!.answers)).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Question 1, answered' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Flag for review' }))
    expect(screen.getByRole('button', { name: 'Question 1, answered, flagged for review' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Question 4,/ }))
    expect(await screen.findByText('Question 4 of 10')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Question 5 of 10')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('Question 4 of 10')).toBeInTheDocument()
  })

  it('lets a student change or clear an answer', async () => {
    await take()
    await userEvent.click(radios()[0]!)
    await userEvent.click(radios()[2]!)
    await waitFor(() => expect(Object.values(myAttempt()!.answers)).toEqual(['c']))
    await userEvent.click(screen.getByRole('button', { name: 'Clear answer' }))
    await waitFor(() => expect(Object.keys(myAttempt()!.answers)).toHaveLength(0))
    expect(screen.getByRole('button', { name: 'Question 1, not answered' })).toBeInTheDocument()
  })

  it('resumes after a refresh with answers, flags and position intact', async () => {
    await take()
    await userEvent.click(radios()[3]!)
    await userEvent.click(screen.getByRole('button', { name: 'Flag for review' }))
    await userEvent.click(screen.getByRole('button', { name: /^Question 6,/ }))
    await waitFor(() => expect(Object.keys(myAttempt()!.answers)).toHaveLength(1))
    cleanup() // the page is closed

    open('/student/exams/e-math-mock/take')
    expect(await screen.findByText('Question 6 of 10')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Question 1, answered, flagged for review' })).toBeInTheDocument()
    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(db.attempts.filter((a) => a.studentId === 'u-student' && a.examId === 'e-math-mock')).toHaveLength(1) // same attempt, not a new one
  })

  it('asks before leaving the page', async () => {
    await take()
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('submitting', () => {
  it('summarises what is unanswered or flagged, submits, and shows no score', async () => {
    await take()
    await userEvent.click(radios()[0]!)
    await userEvent.click(screen.getByRole('button', { name: 'Flag for review' }))
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    await userEvent.click(radios()[1]!)

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Submit your exam?' })
    expect(dialog).toHaveTextContent('answered 2 of 10 questions')
    expect(dialog).toHaveTextContent('8 are unanswered')
    expect(dialog).toHaveTextContent('1 is flagged for review')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(myAttempt()!.submittedAt).toBeNull() // cancelling does not submit

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Submit exam' }))

    expect(await screen.findByRole('heading', { name: 'Your exam has been submitted' })).toBeInTheDocument()
    expect(screen.getByText(/SS 3 Mathematics Mock/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(NO_SCORE)
    expect(myAttempt()!.submittedAt).not.toBeNull()
    expect(Object.keys(myAttempt()!.answers)).toHaveLength(2) // answers were saved before submitting
  })

  it('cannot be started again or edited once submitted', async () => {
    await take()
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Submit exam' }))
    await screen.findByRole('heading', { name: 'Your exam has been submitted' })
    cleanup()

    open('/student/exams/e-math-mock/take')
    expect(await screen.findByRole('heading', { name: 'Your exam has been submitted' })).toBeInTheDocument()
    cleanup()
    open()
    const done = (await screen.findByRole('heading', { name: 'Completed' })).closest('section')!
    expect(within(done).getByText('SS 3 Mathematics Mock')).toBeInTheDocument()
  })

  it('does not show the confirmation page to someone who has not submitted', async () => {
    open('/student/exams/e-math-mock/submitted')
    expect(await screen.findByRole('button', { name: 'Start exam' })).toBeInTheDocument() // bounced to the instructions
  })
})

describe('when the connection or time fails', () => {
  const failSaves = () => server.use(rest.put('/me/attempts/:id/answers/:qid', () => HttpResponse.error()))

  it('keeps the answer on the device, says so, and sends it when the connection returns', async () => {
    await take()
    failSaves()
    await userEvent.click(radios()[2]!)
    expect(await screen.findByRole('alert')).toHaveTextContent(/haven’t reached the server/)
    expect(screen.getByText(/Not saved yet/)).toBeInTheDocument()
    expect(Object.keys(myAttempt()!.answers)).toHaveLength(0)
    expect(Object.values(JSON.parse(localStorage.getItem(`hilltop-cbt:pending:${myAttempt()!.id}`)!))).toEqual(['c'])
    expect(screen.getByRole('button', { name: 'Question 1, answered' })).toBeInTheDocument() // the student still sees their choice

    server.resetHandlers()
    act(() => void window.dispatchEvent(new Event('online')))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(screen.getByText('All answers saved')).toBeInTheDocument()
    expect(Object.values(myAttempt()!.answers)).toEqual(['c'])
  })

  it('recovers unsent answers after a refresh', async () => {
    await take()
    failSaves()
    await userEvent.click(radios()[1]!)
    await screen.findByRole('alert')
    cleanup()
    server.resetHandlers()

    open('/student/exams/e-math-mock/take')
    await screen.findByText('Question 1 of 10')
    await waitFor(() => expect(Object.values(myAttempt()!.answers)).toEqual(['b']))
  })

  it('will not submit while answers are unsaved, and says why', async () => {
    await take()
    failSaves()
    await userEvent.click(radios()[0]!)
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Submit exam' }))
    expect(await screen.findByText(/couldn’t save your latest answers/)).toBeInTheDocument()
    expect(myAttempt()!.submittedAt).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Your exam has been submitted' })).not.toBeInTheDocument()
  })

  it('submits by itself when time runs out', { timeout: 15_000 }, async () => {
    db.exams.find((e) => e.id === 'e-math-mock')!.endsAt = new Date(Date.now() + 2500).toISOString()
    await take()
    await userEvent.click(radios()[0]!)
    expect(screen.getByText(/Less than 1 minute left/)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Your exam has been submitted' }, { timeout: 8000 })).toBeInTheDocument()
    expect(myAttempt()!.submittedAt).not.toBeNull()
    expect(Object.keys(myAttempt()!.answers)).toHaveLength(1)
  })

  it('moves to the confirmation if the server closed the exam while the student was answering', async () => {
    await take()
    myAttempt()!.endsAt = new Date(Date.now() - 1000).toISOString() // server-side deadline passes
    await userEvent.click(radios()[0]!)
    expect(await screen.findByRole('heading', { name: 'Your exam has been submitted' })).toBeInTheDocument()
    expect(myAttempt()!.submittedAt).not.toBeNull()
  })
})

describe('leaving the exam window', () => {
  afterEach(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  })

  it('records it and tells the student it was recorded', async () => {
    await take()
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(myAttempt()!.leftWindowCount).toBe(1))

    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText(/You left the exam window/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(/You left the exam window/)).not.toBeInTheDocument()
  })
})
