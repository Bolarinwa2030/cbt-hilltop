import type { ResultRow } from '@/types/domain'
import { toCsv } from '@/lib/csv'

export const percentOf = (score: number, total: number) => (total > 0 ? Math.round((score / total) * 1000) / 10 : 0)

export function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60), s = seconds % 60
  return m > 0 ? `${m} min ${s} s` : `${s} s`
}

export const resultsCsv = (rows: ResultRow[]) =>
  toCsv(
    ['Name', 'Admission no.', 'Score', 'Out of', 'Percent', 'Adjusted by teacher', 'Original score', 'Time taken (min)', 'Left exam window', 'Submitted at'],
    rows.map((r) => [r.studentName, r.admissionNo, r.score, r.totalMarks, percentOf(r.score, r.totalMarks), r.adjusted ? 'Yes' : 'No', r.autoScore, Math.round((r.timeTakenSeconds / 60) * 10) / 10, r.leftWindowCount, r.submittedAt]),
  )
