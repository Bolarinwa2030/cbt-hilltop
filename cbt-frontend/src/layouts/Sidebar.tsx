import { useQuery } from '@tanstack/react-query'
import { NavLink } from 'react-router-dom'
import { dashboardApi } from '@/api/dashboard'
import { Logo } from '@/components/Logo'
import { navByRole } from '@/config/nav'
import { useAuth } from '@/features/auth/AuthProvider'
import { cn } from '@/lib/cn'

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth()
  const pending = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: dashboardApi.admin,
    enabled: user?.role === 'admin',
    refetchInterval: 60_000,
  }).data?.pendingApprovals
  if (!user || user.role === 'student') return null
  const groups = navByRole[user.role]

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5">
        <Logo subtitle="Examinations" />
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="px-3 pb-1.5 text-xs font-semibold text-muted">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map(({ label, to, icon: Icon, end, badge }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive ? 'bg-brand-900 text-white' : 'text-brand-700 hover:bg-brand-50',
                      )
                    }
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                    {label}
                    {badge === 'pendingApprovals' && !!pending && (
                      <span aria-label={`${pending} waiting`} className="ml-auto rounded-full bg-accent-600 px-2 py-0.5 text-xs font-semibold text-white">{pending}</span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}
