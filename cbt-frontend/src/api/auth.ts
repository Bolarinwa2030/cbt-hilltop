import type { User } from '@/features/auth/types'
import { ApiError, http } from './http'

export interface LoginInput {
  /** Admission number for students, email for teachers and administrators. */
  identifier: string
  password: string
}

export const authApi = {
  login: (input: LoginInput) => http<{ user: User }>('/auth/login', { method: 'POST', json: input }).then((r) => r.user),
  /** Returns null when signed out. */
  me: () =>
    http<{ user: User }>('/auth/me').then(
      (r) => r.user,
      (error) => {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      },
    ),
  logout: () => http<void>('/auth/logout', { method: 'POST' }),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    http<{ user: User }>('/auth/change-password', { method: 'POST', json: input }).then((r) => r.user),
}
