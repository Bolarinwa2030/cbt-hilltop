import type { Assignment, Paginated, Student, StudentInput, Teacher, TeacherCreated, TeacherInput } from '@/types/domain'
import { http } from './http'
import { qs, type ListParams } from './query'

export const studentsApi = {
  list: (params: ListParams & { classId?: string; status?: string } = {}) =>
    http<Paginated<Student>>(`/students${qs(params)}`),
  get: (id: string) => http<Student>(`/students/${id}`),
  create: (input: StudentInput) => http<Student>('/students', { method: 'POST', json: input }),
  update: (id: string, input: Partial<StudentInput>) => http<Student>(`/students/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => http<void>(`/students/${id}`, { method: 'DELETE' }),
  /** Puts the student's password back to their surname. */
  resetPassword: (id: string) => http<void>(`/students/${id}/reset-password`, { method: 'POST' }),
  /** CSV is parsed in the browser; rows are sent here. Rows that fail are reported, the rest are saved. */
  bulkCreate: (students: StudentInput[]) =>
    http<{ created: number; errors: { row: number; message: string }[] }>('/students/bulk', { method: 'POST', json: { students } }),
}

export const teachersApi = {
  list: (params: ListParams = {}) => http<Paginated<Teacher>>(`/teachers${qs(params)}`),
  create: (input: TeacherInput) => http<TeacherCreated>('/teachers', { method: 'POST', json: input }),
  /** Issues a new temporary password. It is returned once and never again. */
  resetPassword: (id: string) => http<{ temporaryPassword: string }>(`/teachers/${id}/reset-password`, { method: 'POST' }),
  update: (id: string, input: Partial<TeacherInput>) => http<Teacher>(`/teachers/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => http<void>(`/teachers/${id}`, { method: 'DELETE' }),
  /** Replaces the teacher's whole list of class + subject assignments. */
  setAssignments: (id: string, assignments: Assignment[]) =>
    http<Teacher>(`/teachers/${id}/assignments`, { method: 'PUT', json: { assignments } }),
}

/** What the signed-in teacher is allowed to write questions and exams for. */
export const teacherSelfApi = {
  assignments: () => http<Assignment[]>('/me/assignments'),
}
