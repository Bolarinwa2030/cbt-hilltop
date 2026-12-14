import { SESSION_KEY } from '@/mocks/demoAccounts'
import { classesApi } from './catalog'
import { examsApi } from './exams'
import { ApiError } from './http'
import { studentsApi } from './people'
import { settingsApi } from './settings'
import { questionsApi } from './questions'
import { resultsApi } from './results'
import { studentApi } from './student'

const as = (userId: string) => sessionStorage.setItem(SESSION_KEY, userId)

async function expectFail(promise: Promise<unknown>, status: number, code?: string) {
  const error = await promise.then(() => null, (e) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).status).toBe(status)
  if (code) expect((error as ApiError).code).toBe(code)
  return error as ApiError
}

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString()

describe('access control', () => {
  it('rejects signed-out requests', async () => {
    await expectFail(classesApi.list(), 401)
  })

  it('keeps students out of staff endpoints', async () => {
    as('u-student')
    await expectFail(resultsApi.forExam('e-bio-past'), 403)
    await expectFail(studentsApi.list(), 403)
  })

  it('shows a teacher only their own questions, exams and results', async () => {
    as('u-teacher')
    const questions = await questionsApi.list({ pageSize: 100 })
    expect(questions.items.every((q) => q.ownerId === 'u-teacher')).toBe(true)
    const exams = await examsApi.list()
    expect(exams.items.every((e) => e.ownerId === 'u-teacher')).toBe(true)
    await expectFail(resultsApi.forExam('e-bio-past'), 404) // belongs to another teacher
  })
})

describe('student side never leaks answers or scores', () => {
  it('lists exams with statuses and no marks', async () => {
    as('u-student')
    const exams = await studentApi.exams()
    expect(exams.find((e) => e.id === 'e-math-mock')?.status).toBe('available')
    expect(exams.find((e) => e.id === 'e-bio-past')?.status).toBe('submitted')
    const keys = exams.flatMap((e) => Object.keys(e))
    expect(keys.filter((k) => /score|correct|answers?$/i.test(k))).toEqual([])
  })

  it('starts, autosaves, resumes and submits without exposing a key or score', async () => {
    as('u-student')
    const session = await studentApi.start('e-math-mock')
    const questionKeys = session.questions.flatMap((q) => [...Object.keys(q), ...q.options.flatMap((o) => Object.keys(o))])
    expect(questionKeys.filter((k) => /correct|score/i.test(k))).toEqual([])
    const [first] = session.questions
    await studentApi.saveAnswer(session.attemptId, first!.id, first!.options[0]!.id)

    const resumed = await studentApi.start('e-math-mock')
    expect(resumed.attemptId).toBe(session.attemptId)
    expect(resumed.answers[first!.id]).toBe(first!.options[0]!.id)

    const receipt = await studentApi.submit(session.attemptId)
    expect(Object.keys(receipt).sort()).toEqual(['status', 'submittedAt'])

    await expectFail(studentApi.saveAnswer(session.attemptId, first!.id, null), 409, 'ATTEMPT_CLOSED')
    await expectFail(studentApi.start('e-math-mock'), 409, 'ALREADY_SUBMITTED')
  })

  it('refuses to start an exam that has not opened', async () => {
    as('u-teacher')
    const draft = await examsApi.get('e-bsc-test')
    expect(draft.status).toBe('draft')
    as('u-student')
    await expectFail(studentApi.start('e-bsc-test'), 404) // not approved, so invisible to students
  })
})

describe('exam approval', () => {
  it('moves from draft to approved, and only an admin can approve', async () => {
    as('u-teacher')
    const { items } = await questionsApi.list({ subjectId: 'sub-math', pageSize: 100 })
    const exam = await examsApi.create({
      title: 'Algebra check', subjectId: 'sub-math', classId: 'c-ss3sci', durationMinutes: 20, startsAt: inDays(1), endsAt: inDays(2),
      questionIds: items.slice(0, 3).map((q) => q.id), marksPerQuestion: 2, passMark: 50, shuffleQuestions: false, shuffleOptions: false, instructions: '',
    })
    expect(exam.status).toBe('draft')
    expect((await examsApi.submitForApproval(exam.id)).status).toBe('pending_approval')
    await expectFail(examsApi.approve(exam.id), 403)
    await expectFail(examsApi.update(exam.id, { title: 'Changed' }), 409, 'EXAM_LOCKED')

    as('u-admin')
    const error = await expectFail(examsApi.reject(exam.id, ''), 422)
    expect(error.fieldErrors?.comment).toBeTruthy()
    expect((await examsApi.approve(exam.id)).status).toBe('approved')
  })

  it('stops a teacher building an exam for a subject they are not assigned', async () => {
    as('u-teacher')
    const error = await expectFail(
      examsApi.create({
        title: 'Not mine', subjectId: 'sub-eng', classId: 'c-ss2art', durationMinutes: 20, startsAt: inDays(1), endsAt: inDays(2),
        questionIds: [], marksPerQuestion: 1, passMark: 50, shuffleQuestions: false, shuffleOptions: false, instructions: '',
      }),
      422,
    )
    expect(error.fieldErrors?.classId).toBeTruthy()
  })
})

describe('results', () => {
  it('requires a reason to adjust a score, keeps the original, and locks after finalizing', async () => {
    as('u-teacher2')
    const before = await resultsApi.forExam('e-bio-past')
    const row = before.rows.find((r) => r.score < r.totalMarks)!

    await expectFail(resultsApi.adjustScore(row.attemptId, { score: row.totalMarks, reason: '' }), 422)
    await resultsApi.adjustScore(row.attemptId, { score: row.totalMarks, reason: 'Marked wrongly on paper' })

    const after = (await resultsApi.forExam('e-bio-past')).rows.find((r) => r.attemptId === row.attemptId)!
    expect(after).toMatchObject({ score: row.totalMarks, autoScore: row.autoScore, adjusted: true })
    expect((await resultsApi.attempt(row.attemptId)).adjustments).toHaveLength(1)

    as('u-admin')
    await resultsApi.finalize('e-bio-past')
    as('u-teacher2')
    await expectFail(resultsApi.adjustScore(row.attemptId, { score: 0, reason: 'Second change' }), 409, 'RESULTS_FINALIZED')
  })

  it('re-scores everyone when an answer key is corrected, keeping manual adjustments', async () => {
    as('u-teacher2')
    const preview = await examsApi.preview('e-bio-past')
    const q = preview.questions[0]!
    const wrong = q.options.find((o) => o.id !== q.correctOptionId)!.id
    const before = await resultsApi.forExam('e-bio-past')

    const { rescored } = await resultsApi.correctKey('e-bio-past', q.id, wrong)
    expect(rescored).toBe(before.rows.length)
    const after = await resultsApi.forExam('e-bio-past')
    expect(after.rows.map((r) => r.score)).not.toEqual(before.rows.map((r) => r.score))
  })

  it('summarises submissions, averages and the score distribution', async () => {
    as('u-teacher2')
    const { summary, rows } = await resultsApi.forExam('e-bio-past')
    expect(summary.submitted).toBe(rows.length)
    expect(summary.notStarted).toBeGreaterThan(0)
    expect(summary.distribution.reduce((n, d) => n + d.count, 0)).toBe(rows.length)
  })
})

describe('students', () => {
  it('gives each new student a unique admission number', async () => {
    as('u-admin')
    const input = { surname: 'Okoro', firstName: 'Testa', classId: 'c-jss1a', gender: 'female' as const }
    const a = await studentsApi.create({ ...input, email: 'one@x.test' })
    const b = await studentsApi.create({ ...input, email: 'two@x.test' })
    expect(a.admissionNo).not.toBe(b.admissionNo)
    const error = await expectFail(studentsApi.create({ ...input, email: 'one@x.test' }), 422)
    expect(error.fieldErrors?.email).toBeTruthy()
  })

  it('paginates and searches', async () => {
    as('u-admin')
    const page = await studentsApi.list({ page: 2, pageSize: 10 })
    expect(page).toMatchObject({ page: 2, pageSize: 10, total: 30 })
    const found = await studentsApi.list({ search: 'aisha' })
    expect(found.items.every((s) => s.name.toLowerCase().includes('aisha'))).toBe(true)
  })
})

describe('settings', () => {
  it('can be read by anyone signed in but changed only by an administrator', async () => {
    const next = { schoolName: 'Hilltop Academy', motto: 'Brain Builders', session: '2027/2028', term: 'Third term' as const, requireStudentPasswordChange: false }
    as('u-student')
    expect((await settingsApi.get()).session).toBe('2026/2027')
    await expectFail(settingsApi.update(next), 403)
    as('u-teacher')
    await expectFail(settingsApi.update(next), 403)
    as('u-admin')
    expect((await settingsApi.update(next)).term).toBe('Third term')
    const error = await expectFail(settingsApi.update({ ...next, session: '2027/2029' }), 422)
    expect(error.fieldErrors?.session).toBeTruthy()
  })
})

describe('window-leave tracking', () => {
  it('counts leaves only while the exam is open, and shows the count to the teacher', async () => {
    as('u-student')
    const session = await studentApi.start('e-math-mock')
    await studentApi.reportEvent(session.attemptId, 'left_window')
    await studentApi.reportEvent(session.attemptId, 'left_window')
    await studentApi.submit(session.attemptId)
    await studentApi.reportEvent(session.attemptId, 'left_window') // after submitting: ignored
    as('u-teacher')
    const { rows } = await resultsApi.forExam('e-math-mock')
    expect(rows[0]!.leftWindowCount).toBe(2)
  })
})
