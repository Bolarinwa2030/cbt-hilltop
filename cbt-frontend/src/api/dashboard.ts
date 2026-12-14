import type { AdminDashboard, TeacherDashboard } from '@/types/domain'
import { http } from './http'

export const dashboardApi = {
  admin: () => http<AdminDashboard>('/dashboard/admin'),
  teacher: () => http<TeacherDashboard>('/dashboard/teacher'),
}
