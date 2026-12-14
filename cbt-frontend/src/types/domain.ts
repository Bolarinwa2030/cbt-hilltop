/* Shapes shared by the API modules, the mock backend and (later) the screens.
 * API_CONTRACT.md describes the same shapes for the backend. All dates are ISO 8601 strings (UTC). */

export interface Paginated<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface SchoolClass { id: string; name: string; studentCount: number }
export interface Subject { id: string; name: string; code: string }

export interface Student {
  id: string
  /** Display name: first name then surname. Built by the server from the two parts below. */
  name: string
  surname: string
  firstName: string
  admissionNo: string
  /** Optional. Students log in with their admission number. */
  email?: string
  classId: string
  className: string
  gender: 'female' | 'male'
  status: 'active' | 'inactive'
  parentName?: string
  parentPhone?: string
}
export type StudentInput = Pick<Student, 'surname' | 'firstName' | 'classId' | 'gender'> &
  Partial<Pick<Student, 'email' | 'parentName' | 'parentPhone' | 'status'>>

export interface Assignment { classId: string; subjectId: string }
export interface Teacher {
  id: string
  name: string
  email: string
  status: 'active' | 'inactive'
  assignments: Assignment[]
}
export type TeacherInput = Pick<Teacher, 'name' | 'email'> & Partial<Pick<Teacher, 'status'>>
/** Returned once, when a teacher is created. The password is never shown again. */
export type TeacherCreated = Teacher & { temporaryPassword: string }

export interface QuestionOption { id: string; text: string }
export interface Question {
  id: string
  subjectId: string
  classId: string
  ownerId: string
  text: string
  options: QuestionOption[]
  correctOptionId: string
  createdAt: string
  /** True once a student has started an exam that uses it; edits are then refused. */
  locked: boolean
}
export interface QuestionInput {
  subjectId: string
  classId: string
  text: string
  options: string[]
  correctIndex: number
}
export interface ParsedQuestion { text: string; options: string[]; correctIndex: number | null; issues: string[] }

export type ExamStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected'
export type ExamPhase = 'upcoming' | 'open' | 'closed'
export interface Exam {
  id: string
  title: string
  subjectId: string
  subjectName: string
  classId: string
  className: string
  ownerId: string
  ownerName: string
  durationMinutes: number
  startsAt: string
  endsAt: string
  questionIds: string[]
  questionCount: number
  marksPerQuestion: number
  /** Percentage needed to pass. */
  passMark: number
  shuffleQuestions: boolean
  shuffleOptions: boolean
  instructions: string
  status: ExamStatus
  rejectionComment?: string
  /** Derived from the clock: before startsAt, between, after endsAt. */
  phase: ExamPhase
  resultsFinalized: boolean
  createdAt: string
}
export type ExamInput = Pick<
  Exam,
  'title' | 'subjectId' | 'classId' | 'durationMinutes' | 'startsAt' | 'endsAt' | 'questionIds' | 'marksPerQuestion' |
  'passMark' | 'shuffleQuestions' | 'shuffleOptions' | 'instructions'
>
export interface ExamPreview extends Exam { questions: Question[] }

/* ---------- Student side: never contains answer keys or scores ---------- */
export type StudentExamStatus = 'upcoming' | 'available' | 'in_progress' | 'submitted' | 'missed'
export interface StudentExam {
  id: string
  title: string
  subjectName: string
  className: string
  durationMinutes: number
  startsAt: string
  endsAt: string
  questionCount: number
  instructions: string
  status: StudentExamStatus
}
export interface AttemptSession {
  attemptId: string
  /** Server clock at response time; the client uses it to correct for clock drift. */
  serverNow: string
  /** Hard deadline. The server auto-submits at this time. */
  endsAt: string
  questions: { id: string; text: string; options: QuestionOption[] }[]
  /** questionId -> chosen optionId (restored when resuming). */
  answers: Record<string, string>
}
export interface SubmitReceipt { status: 'submitted'; submittedAt: string }

/* ---------- Results (admin and the owning teacher only) ---------- */
export interface ScoreAdjustment {
  id: string
  attemptId: string
  previousScore: number
  newScore: number
  reason: string
  changedBy: string
  changedAt: string
}
export interface ResultRow {
  attemptId: string
  studentId: string
  studentName: string
  admissionNo: string
  /** Score currently counted (adjusted if an adjustment exists). */
  score: number
  autoScore: number
  adjusted: boolean
  totalMarks: number
  submittedAt: string
  timeTakenSeconds: number
  /** How many times the student left the exam window (switched tab or app) during the exam. */
  leftWindowCount: number
}
export interface ResultsSummary {
  eligible: number
  submitted: number
  inProgress: number
  notStarted: number
  average: number
  highest: number
  lowest: number
  passRate: number
  distribution: { band: string; count: number }[]
}
export interface ExamResults { exam: Exam; summary: ResultsSummary; rows: ResultRow[] }
export interface AttemptDetail extends ResultRow {
  answers: { questionId: string; text: string; options: QuestionOption[]; chosenOptionId: string | null; correctOptionId: string }[]
  adjustments: ScoreAdjustment[]
}
export interface QuestionStat { questionId: string; text: string; answered: number; correct: number; percentCorrect: number }
export interface LiveProgress { eligible: number; notStarted: number; inProgress: number; submitted: number }

/* ---------- Dashboards ---------- */
export interface AdminDashboard {
  students: number
  teachers: number
  pendingApprovals: number
  openExams: number
  upcomingExams: number
}
export interface TeacherDashboard {
  questions: number
  exams: number
  pendingApproval: number
  openExams: number
  recentlyClosed: { examId: string; title: string; submitted: number }[]
}

/* ---------- Settings ---------- */
export const TERMS = ['First term', 'Second term', 'Third term'] as const
export type Term = (typeof TERMS)[number]
export interface SchoolSettings {
  schoolName: string
  motto: string
  /** Academic session, for example "2026/2027". */
  session: string
  term: Term
  /** When on, students must choose their own password the first time they log in. */
  requireStudentPasswordChange: boolean
}
