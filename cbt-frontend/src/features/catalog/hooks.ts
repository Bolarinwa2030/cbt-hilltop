import { useQuery } from '@tanstack/react-query'
import { classesApi, subjectsApi } from '@/api/catalog'

export const useClasses = () => useQuery({ queryKey: ['classes'], queryFn: classesApi.list })
export const useSubjects = () => useQuery({ queryKey: ['subjects'], queryFn: subjectsApi.list })

import { teacherSelfApi } from '@/api/people'

export interface PairOption { value: string; classId: string; subjectId: string; label: string }

/** The class + subject pairs the signed-in teacher may use, with readable labels. */
export function useAssignmentOptions() {
  const mine = useQuery({ queryKey: ['me', 'assignments'], queryFn: teacherSelfApi.assignments })
  const classes = useClasses()
  const subjects = useSubjects()
  const options: PairOption[] = (mine.data ?? []).map((a) => ({
    value: `${a.classId}|${a.subjectId}`, classId: a.classId, subjectId: a.subjectId,
    label: `${subjects.data?.find((s) => s.id === a.subjectId)?.name ?? 'Subject'} · ${classes.data?.find((c) => c.id === a.classId)?.name ?? 'Class'}`,
  }))
  return { options, isLoading: mine.isLoading || classes.isLoading || subjects.isLoading }
}
