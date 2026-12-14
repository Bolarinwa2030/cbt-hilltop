import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { AppShell } from '@/layouts/AppShell'
import { StudentLayout } from '@/layouts/StudentLayout'
import { LoginPage } from '@/pages/auth/LoginPage'
import { NotFoundPage } from '@/pages/errors/NotFoundPage'
import { RouteErrorPage } from '@/pages/errors/RouteErrorPage'
import { RedirectIfAuthed, RequireAuth, RequireRole, RootRedirect } from './guards'

export const routes: RouteObject[] = [
  {
    errorElement: <RouteErrorPage />,
    children: [
  { path: '/', element: <RootRedirect /> },
  { element: <RedirectIfAuthed />, children: [{ path: '/login', element: <LoginPage /> }] },
  {
    element: <RequireAuth />,
    children: [
      { path: '/account/password', lazy: async () => ({ Component: (await import('@/features/account/ChangePasswordPage')).ChangePasswordPage }) },
      {
        element: <RequireRole roles={['admin']} />,
        children: [
          {
            path: '/admin',
            element: <AppShell />,
            children: [
              { index: true, lazy: async () => ({ Component: (await import('@/features/dashboard/AdminDashboard')).AdminDashboard }) },
              { path: 'students', lazy: async () => ({ Component: (await import('@/features/students/StudentsPage')).StudentsPage }) },
              { path: 'teachers', lazy: async () => ({ Component: (await import('@/features/teachers/TeachersPage')).TeachersPage }) },
              { path: 'classes', lazy: async () => ({ Component: (await import('@/features/classes/ClassesPage')).ClassesPage }) },
              { path: 'subjects', lazy: async () => ({ Component: (await import('@/features/subjects/SubjectsPage')).SubjectsPage }) },
              { path: 'questions', lazy: async () => ({ Component: (await import('@/features/questions/QuestionsPage')).QuestionsPage }) },
              { path: 'exams', lazy: async () => ({ Component: (await import('@/features/exams/ExamsPage')).ExamsPage }) },
              { path: 'exams/:examId', lazy: async () => ({ Component: (await import('@/features/exams/ExamDetail')).ExamReviewPage }) },
              { path: 'approvals', lazy: async () => ({ Component: (await import('@/features/exams/ApprovalsPage')).ApprovalsPage }) },
              { path: 'schedule', lazy: async () => ({ Component: (await import('@/features/exams/SchedulePage')).SchedulePage }) },
              { path: 'results', lazy: async () => ({ Component: (await import('@/features/results/ResultsPage')).ResultsPage }) },
              { path: 'results/:examId', lazy: async () => ({ Component: (await import('@/features/results/ExamResultsPage')).ExamResultsPage }) },
              { path: 'settings', lazy: async () => ({ Component: (await import('@/features/settings/SettingsPage')).SettingsPage }) },
            ],
          },
        ],
      },
      {
        element: <RequireRole roles={['teacher']} />,
        children: [
          {
            path: '/teacher',
            element: <AppShell />,
            children: [
              { index: true, lazy: async () => ({ Component: (await import('@/features/dashboard/TeacherDashboard')).TeacherDashboard }) },
              { path: 'questions', lazy: async () => ({ Component: (await import('@/features/questions/QuestionsPage')).QuestionsPage }) },
              { path: 'exams', lazy: async () => ({ Component: (await import('@/features/exams/ExamsPage')).ExamsPage }) },
              { path: 'exams/new', lazy: async () => ({ Component: (await import('@/features/exams/ExamEditorPage')).ExamEditorPage }) },
              { path: 'exams/:examId', lazy: async () => ({ Component: (await import('@/features/exams/ExamEditorPage')).ExamEditorPage }) },
              { path: 'results', lazy: async () => ({ Component: (await import('@/features/results/ResultsPage')).ResultsPage }) },
              { path: 'results/:examId', lazy: async () => ({ Component: (await import('@/features/results/ExamResultsPage')).ExamResultsPage }) },
            ],
          },
        ],
      },
      {
        element: <RequireRole roles={['student']} />,
        children: [
          {
            path: '/student',
            element: <StudentLayout />,
            children: [
              { index: true, lazy: async () => ({ Component: (await import('@/features/student/StudentDashboard')).StudentDashboard }) },
              { path: 'exams/:examId/instructions', lazy: async () => ({ Component: (await import('@/features/student/InstructionsPage')).InstructionsPage }) },
              { path: 'exams/:examId/submitted', lazy: async () => ({ Component: (await import('@/features/student/SubmittedPage')).SubmittedPage }) },
            ],
          },
          // The exam runs full-screen, outside any layout.
          { path: '/student/exams/:examId/take', lazy: async () => ({ Component: (await import('@/features/student/exam/ExamPage')).ExamPage }) },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const router = createBrowserRouter(routes)

