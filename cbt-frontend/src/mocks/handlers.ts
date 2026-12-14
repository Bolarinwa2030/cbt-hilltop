import { delay, http as rest, HttpResponse } from 'msw'
import type { Role, User } from '@/features/auth/types'
import type {
  AttemptDetail, AttemptSession, Exam, ExamPhase, ExamResults, QuestionStat, ResultRow, ResultsSummary, Student, StudentExam,
  StudentExamStatus,
} from '@/types/domain'
import { db, type AttemptRecord, type ExamRecord } from './db'
import { SESSION_KEY } from './demoAccounts'

/* ------------------------------------------------------------------ plumbing */

class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string, public fieldErrors?: Record<string, string>) {
    super(message)
  }
}
const fail = (status: number, message: string, code?: string): never => {
  throw new HttpError(status, message, code)
}
const validate = (errors: Record<string, string>) => {
  if (Object.keys(errors).length) throw new HttpError(422, 'Please fix the highlighted fields.', 'VALIDATION', errors)
}
const latency = () => (import.meta.env.MODE === 'test' ? Promise.resolve() : delay(250))

interface Ctx {
  user: User
  request: Request
  url: URL
  params: Record<string, string>
  json: <T = Record<string, any>>() => Promise<T>
}
type Handler = (ctx: Ctx) => unknown

/** Wraps a handler with latency, session + role checks and error formatting. */
const route =
  (roles: Role[] | null, handler: Handler) =>
  async ({ request, params }: { request: Request; params: Record<string, string | readonly string[] | undefined> }) => {
    await latency()
    const user = db.users.find((u) => u.id === sessionStorage.getItem(SESSION_KEY))
    try {
      if (!user) return fail(401, 'Sign in to continue.', 'UNAUTHENTICATED')
      if (roles && !roles.includes(user.role)) return fail(403, 'You do not have access to this.', 'FORBIDDEN')
      const flat = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
      const out = await handler({ user, request, url: new URL(request.url), params: flat, json: () => request.json() })
      return out === undefined ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(out as object)
    } catch (e) {
      if (e instanceof HttpError) return HttpResponse.json({ message: e.message, code: e.code, fieldErrors: e.fieldErrors }, { status: e.status })
      throw e
    }
  }

const paginate = <T,>(items: T[], url: URL) => {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20))
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: items.length }
}
const matches = (url: URL, ...fields: string[]) => {
  const q = (url.searchParams.get('search') ?? '').trim().toLowerCase()
  return !q || fields.some((f) => f.toLowerCase().includes(q))
}
const nextId = (prefix: string) => `${prefix}-${++db.seq}`
const nowIso = () => new Date().toISOString()

/* ---- passwords ---- */
const normName = (s: string) => s.toLowerCase().replace(/[\s'’-]/g, '')
const TEMP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789' // no 0/O, 1/l/I: easy to read out loud
const tempPassword = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => TEMP_ALPHABET[b % TEMP_ALPHABET.length]).join('')
function passwordMatches(userId: string, password: string) {
  const cred = db.credentials[userId]
  if (cred?.password != null) return cred.password === password
  const student = db.students.find((s) => s.id === userId)
  return !!student && normName(password) !== '' && normName(student.surname) === normName(password) // students: the surname
}
function mustChangePassword(user: User) {
  const cred = db.credentials[user.id]
  if (!cred) return false
  return cred.mustChange || (user.role === 'student' && cred.password == null && db.settings.requireStudentPasswordChange)
}
const publicUser = (u: User): User => ({ ...u, mustChangePassword: mustChangePassword(u) })
const LOCK_AFTER = 5
const LOCK_MINUTES = 5

/* ------------------------------------------------------------------ views and rules */

const className = (id: string) => db.classes.find((c) => c.id === id)?.name ?? ''
const subjectName = (id: string) => db.subjects.find((s) => s.id === id)?.name ?? ''
const studentView = (s: (typeof db.students)[number]): Student => ({ ...s, className: className(s.classId) })
const phaseOf = (e: ExamRecord): ExamPhase => {
  const now = Date.now()
  return now < Date.parse(e.startsAt) ? 'upcoming' : now > Date.parse(e.endsAt) ? 'closed' : 'open'
}
const examView = (e: ExamRecord): Exam => ({
  ...e, phase: phaseOf(e), subjectName: subjectName(e.subjectId), className: className(e.classId),
  ownerName: db.teachers.find((t) => t.id === e.ownerId)?.name ?? '', questionCount: e.questionIds.length,
})
const isLocked = (qid: string) => db.attempts.some((a) => db.exams.find((e) => e.id === a.examId)?.questionIds.includes(qid))
const questionView = (q: (typeof db.questions)[number]) => ({ ...q, locked: isLocked(q.id) })
const teacherCan = (userId: string, classId: string, subjectId: string) =>
  !!db.teachers.find((t) => t.id === userId)?.assignments.some((a) => a.classId === classId && a.subjectId === subjectId)
const examById = (id: string) => db.exams.find((e) => e.id === id) ?? fail(404, 'Exam not found.', 'NOT_FOUND')
const roster = (e: ExamRecord) => db.students.filter((s) => s.classId === e.classId && s.status === 'active')
const totalMarks = (e: ExamRecord) => e.questionIds.length * e.marksPerQuestion

/** Admin may see any exam; a teacher only their own. */
const examForStaff = (user: User, id: string) => {
  const e = examById(id)
  if (user.role === 'teacher' && e.ownerId !== user.id) fail(404, 'Exam not found.', 'NOT_FOUND')
  return e
}
const ownExam = (user: User, id: string) => {
  const e = examById(id)
  if (e.ownerId !== user.id) fail(403, 'Only the teacher who created this exam can do that.', 'FORBIDDEN')
  return e
}

function scoreOf(a: AttemptRecord, e: ExamRecord) {
  const correct = e.questionIds.filter((qid) => a.answers[qid] === db.questions.find((q) => q.id === qid)?.correctOptionId).length
  return correct * e.marksPerQuestion
}
function finish(a: AttemptRecord, e: ExamRecord, at: string) {
  a.submittedAt = at
  a.autoScore = scoreOf(a, e)
  a.score = a.autoScore
}
/** Auto-submits an attempt whose time has run out. */
function settle(a: AttemptRecord) {
  if (!a.submittedAt && Date.now() >= Date.parse(a.endsAt)) finish(a, examById(a.examId), a.endsAt)
  return a
}
const attemptsOf = (examId: string) => db.attempts.filter((a) => a.examId === examId).map(settle)

/* deterministic shuffle so a resumed attempt keeps its order */
function shuffled<T>(items: T[], seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296)
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/* ------------------------------------------------------------------ validation */

function validateExamInput(user: User, input: Record<string, any>) {
  const errors: Record<string, string> = {}
  if (!String(input.title ?? '').trim()) errors.title = 'Enter a title.'
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 1 || input.durationMinutes > 300) errors.durationMinutes = 'Enter a duration between 1 and 300 minutes.'
  const start = Date.parse(input.startsAt), end = Date.parse(input.endsAt)
  if (Number.isNaN(start)) errors.startsAt = 'Choose a start time.'
  if (Number.isNaN(end)) errors.endsAt = 'Choose an end time.'
  else if (!Number.isNaN(start) && end <= start) errors.endsAt = 'The exam must close after it opens.'
  if (!(input.marksPerQuestion > 0)) errors.marksPerQuestion = 'Marks per question must be more than 0.'
  if (!(input.passMark >= 0 && input.passMark <= 100)) errors.passMark = 'Pass mark must be between 0 and 100.'
  if (!teacherCan(user.id, input.classId, input.subjectId)) errors.classId = 'You are not assigned to teach this subject in this class.'
  const ids: string[] = Array.isArray(input.questionIds) ? input.questionIds : []
  const bad = ids.some((qid) => {
    const q = db.questions.find((x) => x.id === qid)
    return !q || q.ownerId !== user.id || q.classId !== input.classId || q.subjectId !== input.subjectId
  })
  if (bad) errors.questionIds = 'Every question must be yours and match the exam’s subject and class.'
  validate(errors)
}
function validateQuestionInput(input: Record<string, any>) {
  const errors: Record<string, string> = {}
  if (!String(input.text ?? '').trim()) errors.text = 'Enter the question.'
  const options: string[] = Array.isArray(input.options) ? input.options.map((o: unknown) => String(o).trim()) : []
  if (options.length < 2 || options.length > 5 || options.some((o) => !o)) errors.options = 'Give between 2 and 5 options, none blank.'
  else if (new Set(options).size !== options.length) errors.options = 'Options must be different from each other.'
  if (!Number.isInteger(input.correctIndex) || input.correctIndex < 0 || input.correctIndex >= options.length) errors.correctIndex = 'Choose the correct option.'
  validate(errors)
  return options
}
function createStudent(input: Record<string, any>) {
  const errors: Record<string, string> = {}
  const surname = String(input.surname ?? '').trim(), firstName = String(input.firstName ?? '').trim()
  const email = String(input.email ?? '').trim()
  if (surname.length < 2) errors.surname = 'Enter the student’s surname.'
  if (firstName.length < 2) errors.firstName = 'Enter the student’s first name.'
  if (email && !/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Enter a valid email address.'
  else if (email && db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) errors.email = 'This email is already in use.'
  if (!db.classes.some((c) => c.id === input.classId)) errors.classId = 'Choose a class.'
  if (!['female', 'male'].includes(input.gender)) errors.gender = 'Choose a gender.'
  validate(errors)
  const highest = Math.max(0, ...db.students.map((s) => Number(s.admissionNo.split('/').pop()) || 0))
  const student = {
    id: nextId('s'), surname, firstName, name: `${firstName} ${surname}`, email: email || undefined, classId: input.classId as string,
    gender: input.gender as 'female' | 'male', status: (input.status ?? 'active') as 'active' | 'inactive',
    admissionNo: `STU/${new Date().getFullYear()}/${String(highest + 1).padStart(3, '0')}`,
    parentName: input.parentName as string | undefined, parentPhone: input.parentPhone as string | undefined,
  }
  db.students.push(student)
  db.users.push({ id: student.id, name: student.name, email, role: 'student', admissionNo: student.admissionNo })
  db.credentials[student.id] = { password: null, mustChange: false } // their password is their surname
  return student
}

/* ------------------------------------------------------------------ results maths */

const rowFor = (a: AttemptRecord, e: ExamRecord): ResultRow => {
  const s = db.students.find((x) => x.id === a.studentId)
  return {
    attemptId: a.id, studentId: a.studentId, studentName: s?.name ?? 'Unknown', admissionNo: s?.admissionNo ?? '',
    score: a.score ?? 0, autoScore: a.autoScore ?? 0, adjusted: a.adjustments.length > 0, totalMarks: totalMarks(e),
    leftWindowCount: a.leftWindowCount, submittedAt: a.submittedAt!, timeTakenSeconds: Math.round((Date.parse(a.submittedAt!) - Date.parse(a.startedAt)) / 1000),
  }
}
function summarize(e: ExamRecord, rows: ResultRow[], all: AttemptRecord[]): ResultsSummary {
  const total = totalMarks(e) || 1
  const pct = rows.map((r) => (r.score / total) * 100)
  const bands = ['0–19', '20–39', '40–59', '60–79', '80–100']
  const distribution = bands.map((band) => ({ band, count: 0 }))
  pct.forEach((p) => (distribution[Math.min(4, Math.floor(p / 20))]!.count += 1))
  const eligible = roster(e).length
  return {
    eligible, submitted: rows.length, inProgress: all.filter((a) => !a.submittedAt).length,
    notStarted: Math.max(0, eligible - all.length),
    average: pct.length ? Math.round((pct.reduce((s, p) => s + p, 0) / pct.length) * 10) / 10 : 0,
    highest: pct.length ? Math.round(Math.max(...pct)) : 0, lowest: pct.length ? Math.round(Math.min(...pct)) : 0,
    passRate: pct.length ? Math.round((pct.filter((p) => p >= e.passMark).length / pct.length) * 100) : 0, distribution,
  }
}

/* ------------------------------------------------------------------ student exam view */

function studentStatus(e: ExamRecord, studentId: string): StudentExamStatus {
  const a = db.attempts.find((x) => x.examId === e.id && x.studentId === studentId)
  if (a) return settle(a).submittedAt ? 'submitted' : 'in_progress'
  const phase = phaseOf(e)
  return phase === 'upcoming' ? 'upcoming' : phase === 'open' ? 'available' : 'missed'
}
function studentExam(e: ExamRecord, studentId: string): StudentExam {
  return {
    id: e.id, title: e.title, subjectName: subjectName(e.subjectId), className: className(e.classId), durationMinutes: e.durationMinutes,
    startsAt: e.startsAt, endsAt: e.endsAt, questionCount: e.questionIds.length, instructions: e.instructions, status: studentStatus(e, studentId),
  }
}
const examForStudent = (user: User, id: string) => {
  const student = db.students.find((s) => s.id === user.id)
  const e = db.exams.find((x) => x.id === id && x.status === 'approved' && x.classId === student?.classId)
  return e ?? fail(404, 'Exam not found.', 'NOT_FOUND')
}
function sessionFor(a: AttemptRecord, e: ExamRecord): AttemptSession {
  const order = e.shuffleQuestions ? shuffled(e.questionIds, a.id) : e.questionIds
  return {
    attemptId: a.id, serverNow: nowIso(), endsAt: a.endsAt, answers: { ...a.answers },
    questions: order.map((qid) => {
      const q = db.questions.find((x) => x.id === qid)!
      return { id: q.id, text: q.text, options: e.shuffleOptions ? shuffled(q.options, a.id + q.id) : q.options } // no answer key
    }),
  }
}

/* ------------------------------------------------------------------ handlers */

export const handlers = [
  /* ---- auth ---- */
  rest.post('/auth/login', async ({ request }) => {
    await latency()
    const { identifier = '', password = '' } = (await request.json()) as Record<string, string>
    const key = identifier.trim().toLowerCase()
    const lock = db.lockouts[key]
    if (lock && lock.until > Date.now()) {
      return HttpResponse.json({ message: `Too many wrong attempts. Try again in ${LOCK_MINUTES} minutes.`, code: 'ACCOUNT_LOCKED' }, { status: 429 })
    }
    // Students log in with their admission number, staff with their email.
    const user = db.users.find((u) => (u.role === 'student' ? u.admissionNo?.toLowerCase() === key : !!u.email && u.email.toLowerCase() === key))
    if (!user || !passwordMatches(user.id, password)) {
      const next = db.lockouts[key] ?? { count: 0, until: 0 }
      next.count += 1
      if (next.count >= LOCK_AFTER) Object.assign(next, { count: 0, until: Date.now() + LOCK_MINUTES * 60_000 })
      db.lockouts[key] = next
      return HttpResponse.json({ message: 'Incorrect login details. Check them and try again.', code: 'INVALID_CREDENTIALS' }, { status: 401 })
    }
    delete db.lockouts[key]
    const inactive = user.role === 'student' ? db.students.find((s) => s.id === user.id)?.status === 'inactive' : db.teachers.find((t) => t.id === user.id)?.status === 'inactive'
    if (inactive) return HttpResponse.json({ message: 'This account is not active. Ask the school administrator.', code: 'ACCOUNT_INACTIVE' }, { status: 403 })
    sessionStorage.setItem(SESSION_KEY, user.id)
    return HttpResponse.json({ user: publicUser(user) })
  }),
  rest.get('/auth/me', route(null, ({ user }) => ({ user: publicUser(user) }))),
  rest.post('/auth/change-password', route(null, async ({ user, json }) => {
    const { currentPassword = '', newPassword = '' } = await json()
    const errors: Record<string, string> = {}
    if (!passwordMatches(user.id, String(currentPassword))) errors.currentPassword = 'That isn’t your current password.'
    const next = String(newPassword)
    if (next.length < 8) errors.newPassword = 'Use at least 8 characters.'
    else if (next === currentPassword) errors.newPassword = 'Choose a password you haven’t used before.'
    else if (user.role === 'student' && normName(next) === normName(db.students.find((s) => s.id === user.id)?.surname ?? '')) errors.newPassword = 'Your password can’t be your surname.'
    validate(errors) // 422, not 401: a wrong current password must not sign the person out
    db.credentials[user.id] = { password: next, mustChange: false }
    return { user: publicUser(user) }
  })),
  rest.post('/auth/logout', async () => {
    sessionStorage.removeItem(SESSION_KEY)
    return new HttpResponse(null, { status: 204 })
  }),

  /* ---- classes and subjects ---- */
  rest.get('/classes', route(['admin', 'teacher'], () =>
    db.classes.map((c) => ({ ...c, studentCount: db.students.filter((s) => s.classId === c.id).length })))),
  rest.post('/classes', route(['admin'], async ({ json }) => {
    const name = String((await json()).name ?? '').trim()
    validate(!name ? { name: 'Enter a class name.' } : db.classes.some((c) => c.name.toLowerCase() === name.toLowerCase()) ? { name: 'This class already exists.' } : {})
    const c = { id: nextId('c'), name }
    db.classes.push(c)
    return { ...c, studentCount: 0 }
  })),
  rest.patch('/classes/:id', route(['admin'], async ({ params, json }) => {
    const c = db.classes.find((x) => x.id === params.id) ?? fail(404, 'Class not found.')
    const name = String((await json()).name ?? '').trim()
    validate(name ? {} : { name: 'Enter a class name.' })
    c.name = name
    return { ...c, studentCount: db.students.filter((s) => s.classId === c.id).length }
  })),
  rest.delete('/classes/:id', route(['admin'], ({ params }) => {
    if (db.students.some((s) => s.classId === params.id)) fail(409, 'Move or remove the students in this class first.', 'CLASS_NOT_EMPTY')
    db.classes = db.classes.filter((c) => c.id !== params.id)
  })),
  rest.get('/subjects', route(['admin', 'teacher'], () => db.subjects)),
  rest.post('/subjects', route(['admin'], async ({ json }) => {
    const { name = '', code = '' } = await json()
    validate({ ...(!String(name).trim() && { name: 'Enter a subject name.' }), ...(!String(code).trim() && { code: 'Enter a short code.' }) })
    const s = { id: nextId('sub'), name: String(name).trim(), code: String(code).trim().toUpperCase() }
    db.subjects.push(s)
    return s
  })),
  rest.patch('/subjects/:id', route(['admin'], async ({ params, json }) => {
    const s = db.subjects.find((x) => x.id === params.id) ?? fail(404, 'Subject not found.')
    const body = await json()
    if (body.name) s.name = String(body.name).trim()
    if (body.code) s.code = String(body.code).trim().toUpperCase()
    return s
  })),
  rest.delete('/subjects/:id', route(['admin'], ({ params }) => {
    if (db.questions.some((q) => q.subjectId === params.id) || db.exams.some((e) => e.subjectId === params.id)) fail(409, 'This subject has questions or exams.', 'SUBJECT_IN_USE')
    db.subjects = db.subjects.filter((s) => s.id !== params.id)
  })),

  rest.get('/me/assignments', route(['teacher'], ({ user }) => db.teachers.find((t) => t.id === user.id)?.assignments ?? [])),

  /* ---- students ---- */
  rest.get('/students', route(['admin', 'teacher'], ({ user, url }) => {
    const taught = user.role === 'teacher' ? new Set(db.teachers.find((t) => t.id === user.id)?.assignments.map((a) => a.classId)) : null
    const classId = url.searchParams.get('classId'), status = url.searchParams.get('status')
    return paginate(
      db.students
        .filter((s) => (!taught || taught.has(s.classId)) && (!classId || s.classId === classId) && (!status || s.status === status) && matches(url, s.name, s.admissionNo))
        .map(studentView),
      url,
    )
  })),
  rest.get('/students/:id', route(['admin'], ({ params }) => studentView(db.students.find((s) => s.id === params.id) ?? fail(404, 'Student not found.')))),
  rest.post('/students', route(['admin'], async ({ json }) => studentView(createStudent(await json())))),
  rest.post('/students/bulk', route(['admin'], async ({ json }) => {
    const rows: Record<string, any>[] = (await json()).students ?? []
    const errors: { row: number; message: string }[] = []
    let created = 0
    rows.forEach((row, i) => {
      try { createStudent(row); created++ } catch (e) {
        errors.push({ row: i + 1, message: e instanceof HttpError ? Object.values(e.fieldErrors ?? {})[0] ?? e.message : 'Could not save this row.' })
      }
    })
    return { created, errors }
  })),
  rest.patch('/students/:id', route(['admin'], async ({ params, json }) => {
    const s = db.students.find((x) => x.id === params.id) ?? fail(404, 'Student not found.')
    const body = await json()
    for (const k of ['surname', 'firstName', 'email', 'classId', 'gender', 'status', 'parentName', 'parentPhone'] as const) if (body[k] !== undefined) (s as any)[k] = typeof body[k] === 'string' ? body[k].trim() || undefined : body[k]
    s.name = `${s.firstName} ${s.surname}`
    const u = db.users.find((x) => x.id === s.id)
    if (u) Object.assign(u, { name: s.name, email: s.email ?? '' })
    return studentView(s)
  })),
  rest.post('/students/:id/reset-password', route(['admin'], ({ params }) => {
    const s = db.students.find((x) => x.id === params.id) ?? fail(404, 'Student not found.')
    db.credentials[s.id] = { password: null, mustChange: false } // back to the surname
    delete db.lockouts[s.admissionNo.toLowerCase()]
  })),
  rest.delete('/students/:id', route(['admin'], ({ params }) => {
    if (db.attempts.some((a) => a.studentId === params.id)) fail(409, 'This student has exam records. Mark them inactive instead.', 'STUDENT_HAS_RECORDS')
    db.students = db.students.filter((s) => s.id !== params.id)
    db.users = db.users.filter((u) => u.id !== params.id)
  })),

  /* ---- teachers ---- */
  rest.get('/teachers', route(['admin'], ({ url }) => paginate(db.teachers.filter((t) => matches(url, t.name, t.email)), url))),
  rest.post('/teachers', route(['admin'], async ({ json }) => {
    const { name = '', email = '' } = await json()
    validate({
      ...(!String(name).trim() && { name: 'Enter the teacher’s full name.' }),
      ...(!/^\S+@\S+\.\S+$/.test(String(email)) ? { email: 'Enter a valid email address.' } : db.users.some((u) => u.email.toLowerCase() === String(email).toLowerCase()) ? { email: 'This email is already in use.' } : {}),
    })
    const t = { id: nextId('t'), name: String(name).trim(), email: String(email).trim(), status: 'active' as const, assignments: [] }
    db.teachers.push(t)
    db.users.push({ id: t.id, name: t.name, email: t.email, role: 'teacher' })
    const temporaryPassword = tempPassword()
    db.credentials[t.id] = { password: temporaryPassword, mustChange: true }
    return { ...t, temporaryPassword } // the only time it is ever returned
  })),
  rest.post('/teachers/:id/reset-password', route(['admin'], ({ params }) => {
    const t = db.teachers.find((x) => x.id === params.id) ?? fail(404, 'Teacher not found.')
    const temporaryPassword = tempPassword()
    db.credentials[t.id] = { password: temporaryPassword, mustChange: true }
    delete db.lockouts[t.email.toLowerCase()]
    return { temporaryPassword }
  })),
  rest.patch('/teachers/:id', route(['admin'], async ({ params, json }) => {
    const t = db.teachers.find((x) => x.id === params.id) ?? fail(404, 'Teacher not found.')
    const body = await json()
    for (const k of ['name', 'email', 'status'] as const) if (body[k] !== undefined) (t as any)[k] = body[k]
    return t
  })),
  rest.put('/teachers/:id/assignments', route(['admin'], async ({ params, json }) => {
    const t = db.teachers.find((x) => x.id === params.id) ?? fail(404, 'Teacher not found.')
    const list: { classId: string; subjectId: string }[] = (await json()).assignments ?? []
    validate(list.every((a) => db.classes.some((c) => c.id === a.classId) && db.subjects.some((s) => s.id === a.subjectId)) ? {} : { assignments: 'Choose real classes and subjects.' })
    t.assignments = list.filter((a, i) => list.findIndex((b) => b.classId === a.classId && b.subjectId === a.subjectId) === i)
    return t
  })),
  rest.delete('/teachers/:id', route(['admin'], ({ params }) => {
    if (db.exams.some((e) => e.ownerId === params.id)) fail(409, 'This teacher owns exams. Mark them inactive instead.', 'TEACHER_HAS_EXAMS')
    db.teachers = db.teachers.filter((t) => t.id !== params.id)
    db.users = db.users.filter((u) => u.id !== params.id)
  })),

  /* ---- questions (teachers write, admin reads) ---- */
  rest.get('/questions', route(['admin', 'teacher'], ({ user, url }) => {
    const subjectId = url.searchParams.get('subjectId'), classId = url.searchParams.get('classId')
    return paginate(
      db.questions
        .filter((q) => (user.role === 'admin' || q.ownerId === user.id) && (!subjectId || q.subjectId === subjectId) && (!classId || q.classId === classId) && matches(url, q.text))
        .map(questionView),
      url,
    )
  })),
  rest.get('/questions/:id', route(['admin', 'teacher'], ({ user, params }) => {
    const q = db.questions.find((x) => x.id === params.id && (user.role === 'admin' || x.ownerId === user.id)) ?? fail(404, 'Question not found.')
    return questionView(q)
  })),
  rest.post('/questions', route(['teacher'], async ({ user, json }) => {
    const body = await json()
    const options = validateQuestionInput(body)
    if (!teacherCan(user.id, body.classId, body.subjectId)) fail(403, 'You are not assigned to teach this subject in this class.', 'NOT_ASSIGNED')
    const q = {
      id: nextId('q'), subjectId: body.subjectId, classId: body.classId, ownerId: user.id, text: String(body.text).trim(), createdAt: nowIso(),
      options: options.map((text, i) => ({ id: 'abcde'[i]!, text })), correctOptionId: 'abcde'[body.correctIndex]!,
    }
    db.questions.push(q)
    return questionView(q)
  })),
  rest.post('/questions/bulk', route(['teacher'], async ({ user, json }) => {
    const body = await json()
    if (!teacherCan(user.id, body.classId, body.subjectId)) fail(403, 'You are not assigned to teach this subject in this class.', 'NOT_ASSIGNED')
    let created = 0
    for (const item of body.questions ?? []) {
      const options = validateQuestionInput(item)
      db.questions.push({
        id: nextId('q'), subjectId: body.subjectId, classId: body.classId, ownerId: user.id, text: String(item.text).trim(), createdAt: nowIso(),
        options: options.map((text, i) => ({ id: 'abcde'[i]!, text })), correctOptionId: 'abcde'[item.correctIndex]!,
      })
      created++
    }
    return { created }
  })),
  rest.post('/questions/import/preview', route(['teacher'], async ({ request }) => {
    const file = (await request.formData()).get('file')
    const name = file && typeof file !== 'string' ? file.name : ''
    if (!/\.docx?$/i.test(name)) fail(422, 'Upload a Word document (.docx or .doc).', 'VALIDATION')
    // The real backend parses the document. The mock returns a fixed sample so the review screen can be built.
    return {
      items: [
        { text: 'Sample question one?', options: ['A', 'B', 'C', 'D'], correctIndex: 0, issues: [] },
        { text: 'Sample question two?', options: ['A', 'B', 'C', 'D'], correctIndex: 2, issues: [] },
        { text: 'Sample question three?', options: ['A', 'B'], correctIndex: null, issues: ['No correct answer was marked.'] },
      ],
    }
  })),
  rest.patch('/questions/:id', route(['teacher'], async ({ user, params, json }) => {
    const q = db.questions.find((x) => x.id === params.id && x.ownerId === user.id) ?? fail(404, 'Question not found.')
    if (isLocked(q.id)) fail(409, 'Students have already taken an exam using this question, so it can’t be edited.', 'QUESTION_LOCKED')
    const body = { text: q.text, options: q.options.map((o) => o.text), correctIndex: q.options.findIndex((o) => o.id === q.correctOptionId), ...(await json()) }
    const options = validateQuestionInput(body)
    q.text = String(body.text).trim()
    q.options = options.map((text, i) => ({ id: 'abcde'[i]!, text }))
    q.correctOptionId = 'abcde'[body.correctIndex]!
    return questionView(q)
  })),
  rest.delete('/questions/:id', route(['teacher'], ({ user, params }) => {
    const q = db.questions.find((x) => x.id === params.id && x.ownerId === user.id) ?? fail(404, 'Question not found.')
    if (db.exams.some((e) => e.questionIds.includes(q.id))) fail(409, 'This question is part of an exam. Remove it from the exam first.', 'QUESTION_IN_USE')
    db.questions = db.questions.filter((x) => x.id !== q.id)
  })),

  /* ---- exams and approvals ---- */
  rest.get('/exams', route(['admin', 'teacher'], ({ user, url }) => {
    const status = url.searchParams.get('status'), subjectId = url.searchParams.get('subjectId'), classId = url.searchParams.get('classId')
    return paginate(
      db.exams
        .filter((e) => (user.role === 'admin' || e.ownerId === user.id) && (!status || e.status === status) && (!subjectId || e.subjectId === subjectId) && (!classId || e.classId === classId) && matches(url, e.title))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(examView),
      url,
    )
  })),
  rest.get('/exams/:id', route(['admin', 'teacher'], ({ user, params }) => examView(examForStaff(user, params.id!)))),
  rest.get('/exams/:id/preview', route(['admin', 'teacher'], ({ user, params }) => {
    const e = examForStaff(user, params.id!)
    return { ...examView(e), questions: e.questionIds.map((qid) => questionView(db.questions.find((q) => q.id === qid)!)) }
  })),
  rest.post('/exams', route(['teacher'], async ({ user, json }) => {
    const body = await json()
    validateExamInput(user, body)
    const e: ExamRecord = {
      id: nextId('e'), title: String(body.title).trim(), subjectId: body.subjectId, classId: body.classId, ownerId: user.id,
      durationMinutes: body.durationMinutes, startsAt: body.startsAt, endsAt: body.endsAt, questionIds: body.questionIds,
      marksPerQuestion: body.marksPerQuestion, passMark: body.passMark, shuffleQuestions: !!body.shuffleQuestions, shuffleOptions: !!body.shuffleOptions,
      instructions: String(body.instructions ?? ''), status: 'draft', resultsFinalized: false, createdAt: nowIso(),
    }
    db.exams.push(e)
    return examView(e)
  })),
  rest.patch('/exams/:id', route(['teacher'], async ({ user, params, json }) => {
    const e = ownExam(user, params.id!)
    if (e.status === 'pending_approval') fail(409, 'This exam is waiting for approval and can’t be edited.', 'EXAM_LOCKED')
    if (e.status === 'approved' && phaseOf(e) !== 'upcoming') fail(409, 'This exam has already opened and can’t be edited.', 'EXAM_LOCKED')
    const merged = { ...e, ...(await json()) }
    validateExamInput(user, merged)
    Object.assign(e, { ...merged, id: e.id, ownerId: e.ownerId, status: e.status === 'approved' ? 'pending_approval' : e.status })
    return examView(e) // editing an approved exam sends it back for approval
  })),
  rest.delete('/exams/:id', route(['teacher'], ({ user, params }) => {
    const e = ownExam(user, params.id!)
    if (e.status !== 'draft') fail(409, 'Only drafts can be deleted.', 'EXAM_LOCKED')
    db.exams = db.exams.filter((x) => x.id !== e.id)
  })),
  rest.post('/exams/:id/submit-for-approval', route(['teacher'], ({ user, params }) => {
    const e = ownExam(user, params.id!)
    if (e.status !== 'draft' && e.status !== 'rejected') fail(409, 'This exam has already been submitted.', 'INVALID_STATE')
    if (!e.questionIds.length) fail(422, 'Add at least one question first.', 'VALIDATION')
    e.status = 'pending_approval'
    e.rejectionComment = undefined
    return examView(e)
  })),
  rest.post('/exams/:id/approve', route(['admin'], ({ params }) => {
    const e = examById(params.id!)
    if (e.status !== 'pending_approval') fail(409, 'Only exams waiting for approval can be approved.', 'INVALID_STATE')
    e.status = 'approved'
    return examView(e)
  })),
  rest.post('/exams/:id/reject', route(['admin'], async ({ params, json }) => {
    const e = examById(params.id!)
    const comment = String((await json()).comment ?? '').trim()
    if (e.status !== 'pending_approval') fail(409, 'Only exams waiting for approval can be rejected.', 'INVALID_STATE')
    validate(comment ? {} : { comment: 'Tell the teacher what to change.' })
    e.status = 'rejected'
    e.rejectionComment = comment
    return examView(e)
  })),

  /* ---- student: no answer keys, no scores ---- */
  rest.get('/me/exams', route(['student'], ({ user }) => {
    const student = db.students.find((s) => s.id === user.id)
    return db.exams.filter((e) => e.status === 'approved' && e.classId === student?.classId).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((e) => studentExam(e, user.id))
  })),
  rest.get('/me/exams/:id', route(['student'], ({ user, params }) => studentExam(examForStudent(user, params.id!), user.id))),
  rest.post('/me/exams/:id/start', route(['student'], ({ user, params }) => {
    const e = examForStudent(user, params.id!)
    let a = db.attempts.find((x) => x.examId === e.id && x.studentId === user.id)
    if (a && settle(a).submittedAt) fail(409, 'You have already submitted this exam.', 'ALREADY_SUBMITTED')
    if (!a) {
      if (phaseOf(e) !== 'open') fail(409, 'This exam is not open right now.', 'EXAM_NOT_OPEN')
      const started = Date.now()
      a = {
        id: nextId('a'), examId: e.id, studentId: user.id, startedAt: new Date(started).toISOString(),
        endsAt: new Date(Math.min(started + e.durationMinutes * 60_000, Date.parse(e.endsAt))).toISOString(),
        submittedAt: null, answers: {}, leftWindowCount: 0, autoScore: null, score: null, adjustments: [],
      }
      db.attempts.push(a)
    }
    return sessionFor(a, e)
  })),
  rest.put('/me/attempts/:id/answers/:qid', route(['student'], async ({ user, params, json }) => {
    const a = db.attempts.find((x) => x.id === params.id && x.studentId === user.id) ?? fail(404, 'Attempt not found.')
    if (settle(a).submittedAt) fail(409, 'This exam is closed.', 'ATTEMPT_CLOSED')
    const e = examById(a.examId)
    const q = e.questionIds.includes(params.qid!) ? db.questions.find((x) => x.id === params.qid) : undefined
    if (!q) fail(404, 'Question not found in this exam.')
    const { optionId } = await json()
    if (optionId === null) delete a.answers[params.qid!]
    else if (q!.options.some((o) => o.id === optionId)) a.answers[params.qid!] = optionId
    else fail(422, 'That is not an option for this question.', 'VALIDATION')
  })),
  rest.post('/me/attempts/:id/events', route(['student'], async ({ user, params, json }) => {
    const a = db.attempts.find((x) => x.id === params.id && x.studentId === user.id) ?? fail(404, 'Attempt not found.')
    const { type } = await json()
    if (!['left_window', 'returned'].includes(type)) fail(422, 'Unknown event.', 'VALIDATION')
    if (!settle(a).submittedAt && type === 'left_window') a.leftWindowCount += 1
  })),
  rest.post('/me/attempts/:id/submit', route(['student'], ({ user, params }) => {
    const a = db.attempts.find((x) => x.id === params.id && x.studentId === user.id) ?? fail(404, 'Attempt not found.')
    if (!settle(a).submittedAt) finish(a, examById(a.examId), nowIso())
    return { status: 'submitted', submittedAt: a.submittedAt } // deliberately no score
  })),

  /* ---- results: admin and the owning teacher ---- */
  rest.get('/exams/:id/results', route(['admin', 'teacher'], ({ user, params }): ExamResults => {
    const e = examForStaff(user, params.id!)
    const all = attemptsOf(e.id)
    const rows = all.filter((a) => a.submittedAt).map((a) => rowFor(a, e)).sort((a, b) => b.score - a.score)
    return { exam: examView(e), summary: summarize(e, rows, all), rows }
  })),
  rest.get('/exams/:id/question-stats', route(['admin', 'teacher'], ({ user, params }): QuestionStat[] => {
    const e = examForStaff(user, params.id!)
    const done = attemptsOf(e.id).filter((a) => a.submittedAt)
    return e.questionIds.map((qid) => {
      const q = db.questions.find((x) => x.id === qid)!
      const answered = done.filter((a) => a.answers[qid]).length
      const correct = done.filter((a) => a.answers[qid] === q.correctOptionId).length
      return { questionId: qid, text: q.text, answered, correct, percentCorrect: done.length ? Math.round((correct / done.length) * 100) : 0 }
    })
  })),
  rest.get('/exams/:id/progress', route(['admin', 'teacher'], ({ user, params }) => {
    const e = examForStaff(user, params.id!)
    const all = attemptsOf(e.id)
    const submitted = all.filter((a) => a.submittedAt).length
    return { eligible: roster(e).length, notStarted: Math.max(0, roster(e).length - all.length), inProgress: all.length - submitted, submitted }
  })),
  rest.get('/attempts/:id', route(['admin', 'teacher'], ({ user, params }): AttemptDetail => {
    const a = settle(db.attempts.find((x) => x.id === params.id) ?? fail(404, 'Result not found.'))
    const e = examForStaff(user, a.examId)
    if (!a.submittedAt) fail(409, 'This student has not submitted yet.', 'INVALID_STATE')
    return {
      ...rowFor(a, e), adjustments: a.adjustments,
      answers: e.questionIds.map((qid) => {
        const q = db.questions.find((x) => x.id === qid)!
        return { questionId: qid, text: q.text, options: q.options, chosenOptionId: a.answers[qid] ?? null, correctOptionId: q.correctOptionId }
      }),
    }
  })),
  rest.post('/attempts/:id/adjust-score', route(['teacher'], async ({ user, params, json }) => {
    const a = settle(db.attempts.find((x) => x.id === params.id) ?? fail(404, 'Result not found.'))
    const e = ownExam(user, a.examId)
    if (phaseOf(e) !== 'closed') fail(409, 'Scores can be adjusted after the exam closes.', 'EXAM_NOT_CLOSED')
    if (e.resultsFinalized) fail(409, 'Results are finalized. Ask the administrator to reopen them.', 'RESULTS_FINALIZED')
    const { score, reason = '' } = await json()
    validate({
      ...(!(typeof score === 'number' && score >= 0 && score <= totalMarks(e)) && { score: `Enter a score from 0 to ${totalMarks(e)}.` }),
      ...(String(reason).trim().length < 3 && { reason: 'Give a reason for the change.' }),
    })
    const adjustment = { id: nextId('adj'), attemptId: a.id, previousScore: a.score ?? 0, newScore: score as number, reason: String(reason).trim(), changedBy: user.name, changedAt: nowIso() }
    a.adjustments.push(adjustment)
    a.score = score
    return adjustment
  })),
  rest.post('/exams/:id/questions/:qid/correct-key', route(['teacher'], async ({ user, params, json }) => {
    const e = ownExam(user, params.id!)
    if (e.resultsFinalized) fail(409, 'Results are finalized. Ask the administrator to reopen them.', 'RESULTS_FINALIZED')
    const q = db.questions.find((x) => x.id === params.qid && e.questionIds.includes(x.id)) ?? fail(404, 'Question not found in this exam.')
    const { correctOptionId } = await json()
    if (!q.options.some((o) => o.id === correctOptionId)) fail(422, 'Choose one of the question’s options.', 'VALIDATION')
    q.correctOptionId = correctOptionId
    let rescored = 0
    for (const a of db.attempts) {
      const ex = db.exams.find((x) => x.id === a.examId)!
      if (!a.submittedAt || !ex.questionIds.includes(q.id)) continue
      a.autoScore = scoreOf(a, ex)
      if (!a.adjustments.length) a.score = a.autoScore // manual adjustments are kept
      rescored++
    }
    return { rescored }
  })),
  rest.post('/exams/:id/finalize', route(['admin'], ({ params }) => { examById(params.id!).resultsFinalized = true })),
  rest.post('/exams/:id/unfinalize', route(['admin'], ({ params }) => { examById(params.id!).resultsFinalized = false })),

  /* ---- settings ---- */
  rest.get('/settings', route(null, () => db.settings)),
  rest.put('/settings', route(['admin'], async ({ json }) => {
    const body = await json()
    const errors: Record<string, string> = {}
    const session = String(body.session ?? '').trim()
    const [from, to] = session.split('/').map(Number)
    if (!String(body.schoolName ?? '').trim()) errors.schoolName = 'Enter the school’s name.'
    if (!/^\d{4}\/\d{4}$/.test(session) || to !== from! + 1) errors.session = 'Use the form 2026/2027, with consecutive years.'
    if (!['First term', 'Second term', 'Third term'].includes(body.term)) errors.term = 'Choose a term.'
    validate(errors)
    db.settings = { schoolName: String(body.schoolName).trim(), motto: String(body.motto ?? '').trim(), session, term: body.term, requireStudentPasswordChange: body.requireStudentPasswordChange === true }
    return db.settings
  })),

  /* ---- dashboards ---- */
  rest.get('/dashboard/admin', route(['admin'], () => ({
    students: db.students.filter((s) => s.status === 'active').length, teachers: db.teachers.length,
    pendingApprovals: db.exams.filter((e) => e.status === 'pending_approval').length,
    openExams: db.exams.filter((e) => e.status === 'approved' && phaseOf(e) === 'open').length,
    upcomingExams: db.exams.filter((e) => e.status === 'approved' && phaseOf(e) === 'upcoming').length,
  }))),
  rest.get('/dashboard/teacher', route(['teacher'], ({ user }) => {
    const mine = db.exams.filter((e) => e.ownerId === user.id)
    return {
      questions: db.questions.filter((q) => q.ownerId === user.id).length, exams: mine.length,
      pendingApproval: mine.filter((e) => e.status === 'pending_approval').length,
      openExams: mine.filter((e) => e.status === 'approved' && phaseOf(e) === 'open').length,
      recentlyClosed: mine.filter((e) => e.status === 'approved' && phaseOf(e) === 'closed')
        .map((e) => ({ examId: e.id, title: e.title, submitted: attemptsOf(e.id).filter((a) => a.submittedAt).length })),
    }
  })),
]
