import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectToast, renderScreen } from '@/test/utils'
import { QuestionsPage } from './QuestionsPage'

describe('QuestionsPage', () => {
  it('shows a teacher only their own questions', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-teacher' })
    expect(await screen.findByText('Showing 1–10 of 16')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add question/i })).toBeInTheDocument()
  })

  it('shows an admin every question, read-only', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-admin' })
    expect(await screen.findByText('Showing 1–10 of 24')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add question/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit question' })).not.toBeInTheDocument()
  })

  it('locks a question once students have taken an exam that uses it', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-teacher2', path: '/?search=powerhouse' })
    expect(await screen.findByText('Used in an exam')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Locked: students have taken an exam/ })).toBeDisabled()
  })

  it('validates a new question, then saves it', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-teacher' })
    await screen.findByText('Showing 1–10 of 16')
    await userEvent.click(screen.getByRole('button', { name: /add question/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Add question' })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add question' }))
    expect(await within(dialog).findByText('Enter the question.')).toBeInTheDocument()
    expect(within(dialog).getByText('Choose a subject and class.')).toBeInTheDocument()

    await userEvent.selectOptions(within(dialog).getByLabelText('Subject and class'), 'Mathematics · SS 3 Science')
    await userEvent.type(within(dialog).getByLabelText('Question'), 'What is 2 + 2?')
    for (const [i, text] of ['3', '4', '5', '6'].entries()) await userEvent.type(within(dialog).getByLabelText(`Option ${'ABCD'[i]}`), text)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add question' }))
    expect(await within(dialog).findByText('Choose the correct answer.')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByLabelText('Option B is the correct answer'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add question' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Showing 1–10 of 17')).toBeInTheDocument()
  })

  it('rejects duplicate options', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-teacher' })
    await userEvent.click(await screen.findByRole('button', { name: /add question/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.selectOptions(within(dialog).getByLabelText('Subject and class'), 'Mathematics · SS 3 Science')
    await userEvent.type(within(dialog).getByLabelText('Question'), 'Pick one')
    for (const label of ['A', 'B', 'C', 'D']) await userEvent.type(within(dialog).getByLabelText(`Option ${label}`), 'same')
    await userEvent.click(within(dialog).getByLabelText('Option A is the correct answer'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add question' }))
    expect(await within(dialog).findByText('Options must be different from each other.')).toBeInTheDocument()
  })

  it('imports from Word: review, fix the question with no answer, then save', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-teacher' })
    await screen.findByText('Showing 1–10 of 16')
    await userEvent.click(screen.getByRole('button', { name: /import from word/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Import questions from Word' })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Read document' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Choose a subject and class first.')

    await userEvent.selectOptions(within(dialog).getByLabelText('Subject and class'), 'Mathematics · SS 3 Science')
    await userEvent.upload(within(dialog).getByLabelText('Word document'), new File(['x'], 'set.docx'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Read document' }))

    expect(await within(dialog).findByText(/questions found/)).toHaveTextContent('3 questions found, 1 need attention')
    expect(within(dialog).getByText('No correct answer was marked.')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Save 3 questions' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('1 question needs attention')

    await userEvent.click(within(dialog).getAllByLabelText('Option A is the correct answer')[2]!)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save 3 questions' }))
    await expectToast('3 questions added')
    expect(await screen.findByText('Showing 1–10 of 19')).toBeInTheDocument()
  })

  it('rejects a document that is not Word', async () => {
    renderScreen(<QuestionsPage />, { userId: 'u-teacher' })
    await userEvent.click(await screen.findByRole('button', { name: /import from word/i }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.selectOptions(within(dialog).getByLabelText('Subject and class'), 'Mathematics · SS 3 Science')
    await userEvent.upload(within(dialog).getByLabelText('Word document'), new File(['x'], 'set.pdf'), { applyAccept: false })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Read document' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Upload a Word document')
  })
})
