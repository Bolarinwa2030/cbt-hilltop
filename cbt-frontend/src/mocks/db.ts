import type { User } from '@/features/auth/types'
import type { Assignment, ExamStatus, Question, SchoolClass, SchoolSettings, ScoreAdjustment, Student, Subject } from '@/types/domain'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demoAccounts'

export interface TeacherRecord { id: string; name: string; email: string; status: 'active' | 'inactive'; assignments: Assignment[] }
export interface ExamRecord {
  id: string; title: string; subjectId: string; classId: string; ownerId: string
  durationMinutes: number; startsAt: string; endsAt: string; questionIds: string[]
  marksPerQuestion: number; passMark: number; shuffleQuestions: boolean; shuffleOptions: boolean
  instructions: string; status: ExamStatus; rejectionComment?: string; resultsFinalized: boolean; createdAt: string
}
export interface AttemptRecord {
  id: string; examId: string; studentId: string; startedAt: string; endsAt: string
  submittedAt: string | null; answers: Record<string, string>; leftWindowCount: number
  autoScore: number | null; score: number | null; adjustments: ScoreAdjustment[]
}
export interface Db {
  users: User[]
  classes: Omit<SchoolClass, 'studentCount'>[]
  subjects: Subject[]
  teachers: TeacherRecord[]
  students: Omit<Student, 'className'>[]
  questions: Omit<Question, 'locked'>[]
  exams: ExamRecord[]
  attempts: AttemptRecord[]
  settings: SchoolSettings
  /** password null means "the student's surname" until they choose their own. */
  credentials: Record<string, { password: string | null; mustChange: boolean }>
  lockouts: Record<string, { count: number; until: number }>
  seq: number
}

const iso = (ms: number) => new Date(ms).toISOString()
const HOUR = 3_600_000
const DAY = 24 * HOUR

function seed(): Db {
  const now = Date.now()
  let n = 0
  const id = (prefix: string) => `${prefix}-${++n}`

  const classes = [
    { id: 'c-jss1a', name: 'JSS 1A' }, { id: 'c-jss2a', name: 'JSS 2A' }, { id: 'c-ss2art', name: 'SS 2 Art' },
    { id: 'c-ss3sci', name: 'SS 3 Science' }, { id: 'c-ss3com', name: 'SS 3 Commercial' },
  ]
  const subjects: Subject[] = [
    { id: 'sub-math', name: 'Mathematics', code: 'MTH' }, { id: 'sub-eng', name: 'English Language', code: 'ENG' },
    { id: 'sub-bsc', name: 'Basic Science', code: 'BSC' }, { id: 'sub-bio', name: 'Biology', code: 'BIO' },
    { id: 'sub-eco', name: 'Economics', code: 'ECO' },
  ]
  const teachers: TeacherRecord[] = [
    { id: 'u-teacher', name: 'Tunde Adeyemi', email: 'teacher@hilltop.test', status: 'active',
      assignments: [{ classId: 'c-ss3sci', subjectId: 'sub-math' }, { classId: 'c-jss2a', subjectId: 'sub-bsc' }] },
    { id: 'u-teacher2', name: 'Grace Nwosu', email: 'teacher2@hilltop.test', status: 'active',
      assignments: [{ classId: 'c-ss2art', subjectId: 'sub-eng' }, { classId: 'c-jss1a', subjectId: 'sub-eng' }, { classId: 'c-ss3sci', subjectId: 'sub-bio' }] },
  ]

  const firstNames = ['Aisha', 'Daniel', 'Chidinma', 'Ibrahim', 'Funke', 'Emeka', 'Zainab', 'Tobi', 'Ngozi', 'Samuel', 'Halima', 'Kelechi']
  const lastNames = ['Bello', 'Okafor', 'Eze', 'Musa', 'Adeyemi', 'Nwosu', 'Lawal', 'Ogunleye', 'Danjuma']
  const female = new Set(['Aisha', 'Chidinma', 'Funke', 'Zainab', 'Ngozi', 'Halima'])
  const classIds = ['c-ss3sci', 'c-ss3sci', 'c-ss3com', 'c-jss2a', 'c-ss2art', 'c-jss1a']
  const students: Db['students'] = Array.from({ length: 30 }, (_, i) => {
    const first = firstNames[i % firstNames.length]!
    const last = lastNames[(i * 5 + Math.floor(i / 12)) % lastNames.length]!
    const isDemo = i === 0
    const surname = isDemo ? 'Bello' : last
    return {
      id: isDemo ? 'u-student' : `s-${i + 1}`,
      name: `${first} ${surname}`, surname, firstName: first,
      admissionNo: `STU/2024/${String(i + 1).padStart(3, '0')}`,
      email: isDemo ? 'student@hilltop.test' : undefined, // most students have no email; they log in with their admission number
      classId: classIds[i % classIds.length]!,
      gender: female.has(first) ? 'female' : 'male',
      status: i % 9 === 8 ? 'inactive' : 'active',
      parentName: `${last} Family`, parentPhone: `0803${String(1000000 + i * 137).slice(0, 7)}`,
    }
  })

  const users: User[] = [
    ...DEMO_ACCOUNTS.filter((a) => a.role !== 'student'),
    ...students.map((s): User => ({ id: s.id, name: s.name, email: s.email ?? '', role: 'student', admissionNo: s.admissionNo })),
  ]
  const credentials: Db['credentials'] = Object.fromEntries(
    users.map((u) => [u.id, { password: u.role === 'student' ? null : DEMO_PASSWORD, mustChange: false }]),
  )

  const questions: Db['questions'] = []
  const addQ = (subjectId: string, classId: string, ownerId: string, text: string, options: string[], correct: number) => {
    const qid = id('q')
    questions.push({
      id: qid, subjectId, classId, ownerId, text, createdAt: iso(now - 20 * DAY),
      options: options.map((t, i) => ({ id: 'abcd'[i]!, text: t })), correctOptionId: 'abcd'[correct]!,
    })
    return qid
  }
  const mathIds = Array.from({ length: 12 }, (_, i) => {
    const a = i + 3, b = i + 5, c = a * b
    const opts = [String(c), String(c + 1), String(c - 2), String(c + 10)]
    const k = i % 4
    ;[opts[0], opts[k]] = [opts[k]!, opts[0]!]
    return addQ('sub-math', 'c-ss3sci', 'u-teacher', `What is ${a} × ${b}?`, opts, k)
  })
  const bscIds = [
    addQ('sub-bsc', 'c-jss2a', 'u-teacher', 'The process by which plants make their food is called?', ['Respiration', 'Transpiration', 'Photosynthesis', 'Germination'], 2),
    addQ('sub-bsc', 'c-jss2a', 'u-teacher', 'Which state of matter has a fixed shape?', ['Solid', 'Liquid', 'Gas', 'Plasma'], 0),
    addQ('sub-bsc', 'c-jss2a', 'u-teacher', 'Water boils at what temperature at sea level?', ['50°C', '80°C', '100°C', '120°C'], 2),
    addQ('sub-bsc', 'c-jss2a', 'u-teacher', 'Which organ pumps blood around the body?', ['Lung', 'Heart', 'Kidney', 'Liver'], 1),
  ]
  const bioIds = [
    addQ('sub-bio', 'c-ss3sci', 'u-teacher2', 'Which organelle is known as the powerhouse of the cell?', ['Nucleus', 'Mitochondrion', 'Ribosome', 'Vacuole'], 1),
    addQ('sub-bio', 'c-ss3sci', 'u-teacher2', 'DNA is found mainly in the?', ['Cell wall', 'Nucleus', 'Cytoplasm', 'Membrane'], 1),
    addQ('sub-bio', 'c-ss3sci', 'u-teacher2', 'Which blood cells fight infection?', ['Red cells', 'Platelets', 'White cells', 'Plasma'], 2),
    addQ('sub-bio', 'c-ss3sci', 'u-teacher2', 'The basic unit of life is the?', ['Tissue', 'Cell', 'Organ', 'Atom'], 1),
  ]
  const engIds = [
    addQ('sub-eng', 'c-ss2art', 'u-teacher2', 'Choose the correct plural of "child".', ['Childs', 'Childen', 'Children', 'Childrens'], 2),
    addQ('sub-eng', 'c-ss2art', 'u-teacher2', 'A word opposite in meaning to "brave" is?', ['Bold', 'Cowardly', 'Strong', 'Fierce'], 1),
    addQ('sub-eng', 'c-ss2art', 'u-teacher2', '"She sings beautifully." The word "beautifully" is a?', ['Noun', 'Adjective', 'Adverb', 'Verb'], 2),
    addQ('sub-eng', 'c-ss2art', 'u-teacher2', 'Which sentence is in the past tense?', ['I eat rice', 'I ate rice', 'I will eat rice', 'I am eating rice'], 1),
  ]

  const exam = (e: Partial<ExamRecord> & Pick<ExamRecord, 'id' | 'title' | 'subjectId' | 'classId' | 'ownerId' | 'questionIds' | 'status'>): ExamRecord => ({
    durationMinutes: 30, startsAt: iso(now + 2 * DAY), endsAt: iso(now + 2 * DAY + 3 * HOUR), marksPerQuestion: 2, passMark: 50,
    shuffleQuestions: true, shuffleOptions: false, instructions: 'Answer every question. You cannot restart once you begin.',
    resultsFinalized: false, createdAt: iso(now - 3 * DAY), ...e,
  })
  const exams: ExamRecord[] = [
    exam({ id: 'e-math-mock', title: 'SS 3 Mathematics Mock', subjectId: 'sub-math', classId: 'c-ss3sci', ownerId: 'u-teacher', questionIds: mathIds.slice(0, 10),
      status: 'approved', startsAt: iso(now - HOUR), endsAt: iso(now + 7 * DAY) }),
    exam({ id: 'e-bsc-test', title: 'JSS 2 Basic Science Test', subjectId: 'sub-bsc', classId: 'c-jss2a', ownerId: 'u-teacher', questionIds: bscIds, status: 'draft' }),
    exam({ id: 'e-eng-ca', title: 'SS 2 English Language CA', subjectId: 'sub-eng', classId: 'c-ss2art', ownerId: 'u-teacher2', questionIds: engIds, status: 'pending_approval' }),
    exam({ id: 'e-bio-quiz', title: 'SS 3 Biology Quiz', subjectId: 'sub-bio', classId: 'c-ss3sci', ownerId: 'u-teacher2', questionIds: bioIds, status: 'rejected',
      rejectionComment: 'Question 3 could be read two ways. Reword it and resubmit.' }),
    exam({ id: 'e-bio-past', title: 'SS 3 Biology Test 1', subjectId: 'sub-bio', classId: 'c-ss3sci', ownerId: 'u-teacher2', questionIds: bioIds, status: 'approved',
      startsAt: iso(now - 10 * DAY), endsAt: iso(now - 10 * DAY + 3 * HOUR) }),
  ]

  // Past exam: everyone in SS 3 Science except the last student submitted.
  const past = exams.find((e) => e.id === 'e-bio-past')!
  const roster = students.filter((s) => s.classId === past.classId && s.status === 'active')
  const attempts: AttemptRecord[] = roster.slice(0, -1).map((s, si) => {
    const answers: Record<string, string> = {}
    past.questionIds.forEach((qid, qi) => {
      const q = questions.find((x) => x.id === qid)!
      answers[qid] = (si + qi) % 3 === 0 ? (q.correctOptionId === 'a' ? 'b' : 'a') : q.correctOptionId
    })
    const correct = past.questionIds.filter((qid) => answers[qid] === questions.find((x) => x.id === qid)!.correctOptionId).length
    const startedAt = Date.parse(past.startsAt) + 20 * 60_000
    const taken = (8 + ((si * 7) % 18)) * 60_000
    return {
      id: `a-past-${si}`, examId: past.id, studentId: s.id, startedAt: iso(startedAt), endsAt: iso(startedAt + past.durationMinutes * 60_000),
      submittedAt: iso(startedAt + taken), answers, autoScore: correct * past.marksPerQuestion, score: correct * past.marksPerQuestion, adjustments: [], leftWindowCount: si % 4 === 0 ? 2 : 0,
    }
  })

  return {
    users, classes, subjects, teachers, students, questions, exams, attempts, seq: n + 1000,
    settings: { schoolName: 'Hilltop Academy', motto: 'Brain Builders', session: '2026/2027', term: 'First term', requireStudentPasswordChange: false },
    credentials, lockouts: {},
  }
}

export const db: Db = seed()
export const resetDb = () => Object.assign(db, seed())
