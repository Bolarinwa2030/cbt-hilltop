import type { AttemptDetail, ExamResults, LiveProgress, QuestionStat, ScoreAdjustment } from '@/types/domain'
import { http } from './http'

/** Admin and the owning teacher only. */
export const resultsApi = {
  forExam: (examId: string) => http<ExamResults>(`/exams/${examId}/results`),
  questionStats: (examId: string) => http<QuestionStat[]>(`/exams/${examId}/question-stats`),
  /** Who has started or submitted. Poll every few seconds while an exam is open. */
  progress: (examId: string) => http<LiveProgress>(`/exams/${examId}/progress`),
  attempt: (attemptId: string) => http<AttemptDetail>(`/attempts/${attemptId}`),
  adjustScore: (attemptId: string, input: { score: number; reason: string }) =>
    http<ScoreAdjustment>(`/attempts/${attemptId}/adjust-score`, { method: 'POST', json: input }),
  /** Fixes a wrong answer key and re-scores every attempt that used the question. */
  correctKey: (examId: string, questionId: string, correctOptionId: string) =>
    http<{ rescored: number }>(`/exams/${examId}/questions/${questionId}/correct-key`, { method: 'POST', json: { correctOptionId } }),
  /** Admin only. Teachers can no longer adjust scores once finalized. */
  finalize: (examId: string) => http<void>(`/exams/${examId}/finalize`, { method: 'POST' }),
  unfinalize: (examId: string) => http<void>(`/exams/${examId}/unfinalize`, { method: 'POST' }),
}
