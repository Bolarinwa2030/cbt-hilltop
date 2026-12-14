import {
  BookOpen, CalendarDays, ChartColumn, ClipboardCheck, ClipboardList, FileText,
  GraduationCap, LayoutDashboard, Settings, UserCog, Users,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/features/auth/types'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
  /** Shows a live count next to the label. */
  badge?: 'pendingApprovals'
}
export interface NavGroup {
  label: string
  items: NavItem[]
}

const admin: NavGroup[] = [
  { label: 'Overview', items: [{ label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true }] },
  {
    label: 'People and classes',
    items: [
      { label: 'Students', to: '/admin/students', icon: Users },
      { label: 'Teachers', to: '/admin/teachers', icon: UserCog },
      { label: 'Classes', to: '/admin/classes', icon: GraduationCap },
      { label: 'Subjects', to: '/admin/subjects', icon: BookOpen },
    ],
  },
  {
    label: 'Assessment',
    items: [
      { label: 'Question bank', to: '/admin/questions', icon: FileText },
      { label: 'Exams', to: '/admin/exams', icon: ClipboardList },
      { label: 'Approvals', to: '/admin/approvals', icon: ClipboardCheck, badge: 'pendingApprovals' },
      { label: 'Exam schedule', to: '/admin/schedule', icon: CalendarDays },
    ],
  },
  {
    label: 'Reports',
    items: [
      { label: 'Results and analytics', to: '/admin/results', icon: ChartColumn },
      { label: 'Settings', to: '/admin/settings', icon: Settings },
    ],
  },
]

const teacher: NavGroup[] = [
  { label: 'Overview', items: [{ label: 'Dashboard', to: '/teacher', icon: LayoutDashboard, end: true }] },
  {
    label: 'Assessment',
    items: [
      { label: 'My questions', to: '/teacher/questions', icon: FileText },
      { label: 'My exams', to: '/teacher/exams', icon: ClipboardList },
      { label: 'Results', to: '/teacher/results', icon: ChartColumn },
    ],
  },
]

export const navByRole: Record<Exclude<Role, 'student'>, NavGroup[]> = { admin, teacher }

export const workspaceLabel: Record<Role, string> = {
  admin: 'Administration',
  teacher: 'Teacher workspace',
  student: 'Student portal',
}
