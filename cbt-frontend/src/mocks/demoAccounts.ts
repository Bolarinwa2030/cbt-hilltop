import type { User } from '@/features/auth/types'

export const DEMO_PASSWORD = 'password123'
export const SESSION_KEY = 'hilltop-cbt:mock-user'

export const DEMO_ACCOUNTS: User[] = [
  { id: 'u-admin', name: 'Amaka Okoye', email: 'admin@hilltop.test', role: 'admin' },
  { id: 'u-teacher', name: 'Tunde Adeyemi', email: 'teacher@hilltop.test', role: 'teacher' },
  { id: 'u-teacher2', name: 'Grace Nwosu', email: 'teacher2@hilltop.test', role: 'teacher' },
  { id: 'u-student', name: 'Aisha Bello', email: 'student@hilltop.test', role: 'student', admissionNo: 'STU/2024/001' },
]

/** What the login screen offers in demo mode. A student's password is their surname. */
export const DEMO_LOGINS = [
  { role: 'Admin', identifier: 'admin@hilltop.test', password: DEMO_PASSWORD },
  { role: 'Teacher', identifier: 'teacher@hilltop.test', password: DEMO_PASSWORD },
  { role: 'Teacher', identifier: 'teacher2@hilltop.test', password: DEMO_PASSWORD },
  { role: 'Student', identifier: 'STU/2024/001', password: 'Bello' },
]
