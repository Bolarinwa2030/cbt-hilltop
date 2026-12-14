import type { AttemptSession, StudentExam, SubmitReceipt } from '@/types/domain'
import { http } from './http'

/** Everything a student can do. None of these responses contain answer keys or scores. */
export const studentApi = {
  exams: () => http<StudentExam[]>('/me/exams'),
  exam: (id: string) => http<StudentExam>(`/me/exams/${id}`),
  /** Starts the exam, or resumes it with the remaining time if already started. */
  start: (examId: string) => http<AttemptSession>(`/me/exams/${examId}/start`, { method: 'POST' }),
  /** Autosave. Send optionId null to clear an answer. */
  saveAnswer: (attemptId: string, questionId: string, optionId: string | null) =>
    http<void>(`/me/attempts/${attemptId}/answers/${questionId}`, { method: 'PUT', json: { optionId } }),
  /** Fire-and-forget integrity signal, e.g. the student switched tab. */
  reportEvent: (attemptId: string, type: 'left_window' | 'returned') =>
    http<void>(`/me/attempts/${attemptId}/events`, { method: 'POST', json: { type } }),
  submit: (attemptId: string) => http<SubmitReceipt>(`/me/attempts/${attemptId}/submit`, { method: 'POST' }),
}
