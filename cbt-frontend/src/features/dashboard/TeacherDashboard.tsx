import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { dashboardApi } from '@/api/dashboard'
import { EmptyState, PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { StatCard } from './StatCard'

export function TeacherDashboard() {
  const { user } = useAuth()
  const { data, error, refetch } = useQuery({ queryKey: ['dashboard', 'teacher'], queryFn: dashboardApi.teacher, refetchInterval: 60_000 })
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={`Hello, ${user?.name.split(' ')[0]}`} description="Your questions, exams and the latest results." />
      {error && <p role="alert" className="mb-4 text-sm text-danger-600">We couldn’t load the latest numbers. <button type="button" className="font-semibold underline" onClick={() => refetch()}>Try again</button></p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="My questions" value={data?.questions} to="/teacher/questions" />
        <StatCard label="My exams" value={data?.exams} to="/teacher/exams" />
        <StatCard label="Awaiting approval" value={data?.pendingApproval} to="/teacher/exams?status=pending_approval" />
        <StatCard label="Open now" value={data?.openExams} to="/teacher/results" emphasis={!!data?.openExams} />
      </div>
      <section className="mt-8" aria-labelledby="recent-heading">
        <h2 id="recent-heading" className="mb-3 text-base font-bold text-brand-900">Recently closed exams</h2>
        {data && data.recentlyClosed.length === 0 ? (
          <div className="rounded-xl border border-line bg-white"><EmptyState title="Nothing has closed yet" description="When one of your exams closes, its results are listed here." /></div>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {data?.recentlyClosed.map((e) => (
              <li key={e.examId} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <Link to={`/teacher/results/${e.examId}`} className="font-medium text-brand-900 hover:underline">{e.title}</Link>
                <span className="text-sm text-muted">{e.submitted} submitted</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
