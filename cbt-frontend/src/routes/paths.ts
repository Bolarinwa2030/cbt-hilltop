import type { Role } from '@/features/auth/types'

export const paths = {
  login: '/login',
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
} as const

/** Where each role lands after signing in. */
export const roleHome: Record<Role, string> = {
  admin: paths.admin,
  teacher: paths.teacher,
  student: paths.student,
}
