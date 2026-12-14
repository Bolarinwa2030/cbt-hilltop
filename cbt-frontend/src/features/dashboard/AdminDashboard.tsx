import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { dashboardApi } from '@/api/dashboard'
import { PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { StatCard } from './StatCard'

export function AdminDashboard() {
  const { user } = useAuth()
  const { data, error, refetch } = useQuery({ queryKey: ['dashboard', 'admin'], queryFn: dashboardApi.admin, refetchInterval: 60_000 })
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={`Hello, ${user?.name.split(' ')[0]}`} description="Where the school’s exams stand today." />
      {error && <p role="alert" className="mb-4 text-sm text-danger-600">We couldn’t load the latest numbers. <button type="button" className="font-semibold underline" onClick={() => refetch()}>Try again</button></p>}
      {!!data?.pendingApprovals && (
        <p role="status" className="mb-5 rounded-xl border border-accent-500/50 bg-accent-50 px-4 py-3 text-sm">
          <strong>{data.pendingApprovals}</strong> {data.pendingApprovals === 1 ? 'exam is' : 'exams are'} waiting for your approval. <Link to="/admin/approvals" className="font-semibold text-brand-700 underline">Review {data.pendingApprovals === 1 ? 'it' : 'them'}</Link>
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Awaiting approval" value={data?.pendingApprovals} to="/admin/approvals" emphasis={!!data?.pendingApprovals} />
        <StatCard label="Exams open now" value={data?.openExams} to="/admin/schedule" />
        <StatCard label="Exams coming up" value={data?.upcomingExams} to="/admin/schedule" />
        <StatCard label="Active students" value={data?.students} to="/admin/students" />
        <StatCard label="Teachers" value={data?.teachers} to="/admin/teachers" />
      </div>
    </div>
  )
}
