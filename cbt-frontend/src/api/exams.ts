import type { Exam, ExamInput, ExamPreview, ExamStatus, Paginated } from '@/types/domain'
import { http } from './http'
import { qs, type ListParams } from './query'

export const examsApi = {
  list: (params: ListParams & { status?: ExamStatus; subjectId?: string; classId?: string } = {}) =>
    http<Paginated<Exam>>(`/exams${qs(params)}`),
  get: (id: string) => http<Exam>(`/exams/${id}`),
  /** Exam with full questions and answer keys. Admin and the owning teacher only. */
  preview: (id: string) => http<ExamPreview>(`/exams/${id}/preview`),
  create: (input: ExamInput) => http<Exam>('/exams', { method: 'POST', json: input }),
  update: (id: string, input: Partial<ExamInput>) => http<Exam>(`/exams/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => http<void>(`/exams/${id}`, { method: 'DELETE' }),
  submitForApproval: (id: string) => http<Exam>(`/exams/${id}/submit-for-approval`, { method: 'POST' }),
  approve: (id: string) => http<Exam>(`/exams/${id}/approve`, { method: 'POST' }),
  reject: (id: string, comment: string) => http<Exam>(`/exams/${id}/reject`, { method: 'POST', json: { comment } }),
}
