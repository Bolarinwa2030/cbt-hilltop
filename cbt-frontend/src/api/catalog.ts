import type { SchoolClass, Subject } from '@/types/domain'
import { http } from './http'

export const classesApi = {
  list: () => http<SchoolClass[]>('/classes'),
  create: (input: { name: string }) => http<SchoolClass>('/classes', { method: 'POST', json: input }),
  update: (id: string, input: { name: string }) => http<SchoolClass>(`/classes/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => http<void>(`/classes/${id}`, { method: 'DELETE' }),
}

export const subjectsApi = {
  list: () => http<Subject[]>('/subjects'),
  create: (input: { name: string; code: string }) => http<Subject>('/subjects', { method: 'POST', json: input }),
  update: (id: string, input: { name: string; code: string }) => http<Subject>(`/subjects/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => http<void>(`/subjects/${id}`, { method: 'DELETE' }),
}
