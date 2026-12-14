import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { resultsApi } from '@/api/results'
import { studentApi } from '@/api/student'
import { SESSION_KEY } from '@/mocks/demoAccounts'
import { expectToast, renderScreen } from '@/test/utils'
import { ExamResultsPage } from './ExamResultsPage'
import { ResultsPage } from './ResultsPage'

const routes = (
  <Routes>
    <Route path="/teacher/results" element={<ResultsPage />} />
    <Route path="/teacher/results/:examId" element={<ExamResultsPage />} />
    <Route path="/admin/results" element={<ResultsPage />} />
    <Route path="/admin/results/:examId" element={<ExamResultsPage />} />
  </Routes>
)
const asTeacher2 = (path = '/teacher/results/e-bio-past') => renderScreen(routes, { userId: 'u-teacher2', path })
const asAdmin = (path = '/admin/results/e-bio-past') => renderScreen(routes, { userId: 'u-admin', path })
const viewButton = (name: string) => screen.findByRole('button', { name: `View ${name}’s result` })

async function weakestStudent() {
  const { rows } = await resultsApi.forExam('e-bio-past')
  return rows[rows.length - 1]! // rows come back best first
}

describe('results list', () => {
  it('shows a teacher only their own exams, and an admin all of them', async () => {
    asTeacher2('/teacher/results')
    expect(await screen.findByRole('link', { name: 'SS 3 Biology Test 1' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'SS 3 Mathematics Mock' })).not.toBeInTheDocument()
    cleanup()
    asAdmin('/admin/results')
    expect(await screen.findByRole('link', { name: 'SS 3 Biology Test 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'SS 3 Mathematics Mock' })).toBeInTheDocument()
  })
})

describe('exam results', () => {
  it('shows who submitted, how the class did, and who left the exam window', async () => {
    asTeacher2()
    await screen.findByRole('heading', { name: 'SS 3 Biology Test 1' })
    const summary = await screen.findByLabelText('Summary')
    expect(summary).toHaveTextContent('Submitted9of 10 students')
    expect(summary).toHaveTextContent('Pass mark 50%')
    expect(screen.getByText('How scores are spread')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(10) // header + 9 students
    expect(screen.getAllByText('2 times').length).toBeGreaterThan(0)
  })

  it('filters students by name', async () => {
    asTeacher2()
    const { rows } = await resultsApi.forExam('e-bio-past')
    await userEvent.type(await screen.findByLabelText('Search students'), rows[0]!.admissionNo)
    expect(screen.getAllByRole('row')).toHaveLength(2)
  })

  it('shows each answer next to the correct one, with the student’s choice named in words', async () => {
    asTeacher2()
    const weak = await weakestStudent()
    await userEvent.click(await viewButton(weak.studentName))
    const dialog = await screen.findByRole('dialog', { name: weak.studentName })
    expect(await within(dialog).findAllByText('Correct answer')).toHaveLength(4)
    expect(within(dialog).getAllByText('Student’s answer').length).toBeGreaterThan(0)
  })

  it('exports a CSV named after the exam', async () => {
    let downloaded = ''
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => {}
    const original = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { downloaded = this.download }
    try {
      asTeacher2()
      await userEvent.click(await screen.findByRole('button', { name: /Export CSV/ }))
      expect(downloaded).toBe('ss-3-biology-test-1-results.csv')
    } finally {
      HTMLAnchorElement.prototype.click = original
    }
  })
})

describe('adjusting a score', () => {
  it('needs a sensible score and a reason, keeps the original, and records who changed it', async () => {
    asTeacher2()
    const weak = await weakestStudent()
    await userEvent.click(await viewButton(weak.studentName))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Adjust score' }))

    await userEvent.clear(within(dialog).getByLabelText(/New score/))
    await userEvent.type(within(dialog).getByLabelText(/New score/), '99')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save score' }))
    expect(await within(dialog).findByText('Enter a score from 0 to 8.')).toBeInTheDocument()
    expect(within(dialog).getByText('Give a reason for the change.')).toBeInTheDocument()

    await userEvent.clear(within(dialog).getByLabelText(/New score/))
    await userEvent.type(within(dialog).getByLabelText(/New score/), '8')
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Marked wrongly on paper')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save score' }))
    await expectToast(/Score updated/)

    const history = await within(dialog).findByRole('heading', { name: 'Score history' })
    expect(history.parentElement).toHaveTextContent(`Grace Nwosu changed the score from ${weak.score} to 8`)
    expect(history.parentElement).toHaveTextContent('Marked wrongly on paper')
    expect(dialog).toHaveTextContent(`Original score: ${weak.autoScore}`)

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    const row = (await screen.findByText(weak.admissionNo)).closest('tr')!
    expect(await within(row).findByText('Adjusted')).toBeInTheDocument()
  })

  it('cannot be done while the exam is still open', async () => {
    renderScreen(<div />, { userId: 'u-student' })
    const session = await studentApi.start('e-math-mock')
    await studentApi.submit(session.attemptId)
    cleanup()
    sessionStorage.setItem(SESSION_KEY, 'u-teacher')

    renderScreen(routes, { userId: 'u-teacher', path: '/teacher/results/e-math-mock' })
    const live = await screen.findByLabelText('Live progress')
    await waitFor(() => expect(live).toHaveTextContent('Submitted1'))
    await userEvent.click(await screen.findByRole('button', { name: /View Aisha Bello/ }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Scores can be adjusted after the exam closes.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Adjust score' })).not.toBeInTheDocument()
  })

  it('is not available to an administrator', async () => {
    asAdmin()
    const weak = await weakestStudent()
    await userEvent.click(await viewButton(weak.studentName))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Only the teacher who set the exam can adjust scores.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Adjust score' })).not.toBeInTheDocument()
  })
})

describe('finalizing results', () => {
  it('lets the administrator lock results, which stops teachers changing anything, and reopen them', async () => {
    asAdmin()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalize results' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Finalize results' }))
    expect(await screen.findByRole('button', { name: 'Reopen results' })).toBeInTheDocument()
    expect(screen.getByText('Finalized', { selector: 'span' })).toBeInTheDocument()
    cleanup()

    asTeacher2()
    const weak = await weakestStudent()
    await userEvent.click(await viewButton(weak.studentName))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/Results are finalized/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Adjust score' })).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Questions' }))
    await screen.findByText('Results by question')
    expect(screen.queryByRole('button', { name: 'Correct answer key' })).not.toBeInTheDocument()
    cleanup()

    asAdmin()
    await userEvent.click(await screen.findByRole('button', { name: 'Reopen results' }))
    expect(await screen.findByRole('button', { name: 'Finalize results' })).toBeInTheDocument()
  })

  it('does not offer finalizing while the exam is open', async () => {
    asAdmin('/admin/results/e-math-mock')
    await screen.findByRole('heading', { name: 'SS 3 Mathematics Mock' })
    expect(screen.queryByRole('button', { name: 'Finalize results' })).not.toBeInTheDocument()
  })
})

describe('question analysis', () => {
  it('flags a question few students got right, and re-scores everyone when the key is corrected', async () => {
    asTeacher2()
    const before = await resultsApi.forExam('e-bio-past')
    await userEvent.click(await screen.findByRole('tab', { name: 'Questions' }))
    expect(await screen.findAllByRole('button', { name: 'Correct answer key' })).toHaveLength(4)
    expect(screen.queryByText('Review this question')).not.toBeInTheDocument()

    await userEvent.click(screen.getAllByRole('button', { name: 'Correct answer key' })[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Correct the answer key' })
    const save = await within(dialog).findByRole('button', { name: 'Correct and re-score' })
    expect(save).toBeDisabled() // nothing changed yet
    const options = within(dialog).getAllByRole('radio')
    const current = options.find((o) => (o as HTMLInputElement).checked)!
    await userEvent.click(options.find((o) => o !== current && !(o as HTMLInputElement).checked)!)
    await userEvent.click(save)
    await expectToast(/9 results were re-scored/)

    await waitFor(async () => {
      const after = await resultsApi.forExam('e-bio-past')
      expect(after.rows.map((r) => r.score)).not.toEqual(before.rows.map((r) => r.score))
    })
    expect(await screen.findByText('Review this question')).toBeInTheDocument()
  })

  it('shows the question analysis to an administrator without any editing', async () => {
    asAdmin()
    await userEvent.click(await screen.findByRole('tab', { name: 'Questions' }))
    await screen.findByText('Results by question')
    expect(screen.queryByRole('button', { name: 'Correct answer key' })).not.toBeInTheDocument()
  })

  it('supports keyboard switching between tabs', async () => {
    asTeacher2()
    const tab = await screen.findByRole('tab', { name: 'Students' })
    tab.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Questions' })).toHaveAttribute('aria-selected', 'true')
  })
})
