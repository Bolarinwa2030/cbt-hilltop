import type { Paginated, ParsedQuestion, Question, QuestionInput } from '@/types/domain'
import { http } from './http'
import { qs, type ListParams } from './query'

export const questionsApi = {
  list: (params: ListParams & { subjectId?: string; classId?: string } = {}) =>
    http<Paginated<Question>>(`/questions${qs(params)}`),
  get: (id: string) => http<Question>(`/questions/${id}`),
  create: (input: QuestionInput) => http<Question>('/questions', { method: 'POST', json: input }),
  update: (id: string, input: Partial<QuestionInput>) => http<Question>(`/questions/${id}`, { method: 'PATCH', json: input }),
  remove: (id: string) => http<void>(`/questions/${id}`, { method: 'DELETE' }),
  /** Uploads a .docx; the server parses it and returns what it found. Nothing is saved yet. */
  previewImport: (file: File, target: { subjectId: string; classId: string }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('subjectId', target.subjectId)
    form.append('classId', target.classId)
    return http<{ items: ParsedQuestion[] }>('/questions/import/preview', { method: 'POST', form })
  },
  /** Saves the questions the teacher kept after reviewing the preview. */
  bulkCreate: (input: { subjectId: string; classId: string; questions: Omit<QuestionInput, 'subjectId' | 'classId'>[] }) =>
    http<{ created: number }>('/questions/bulk', { method: 'POST', json: input }),
}
