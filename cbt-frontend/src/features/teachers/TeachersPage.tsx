import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, ListChecks, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/api/http'
import { teachersApi } from '@/api/people'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { inputClass } from '@/components/ui/Field'
import { Pagination } from '@/components/ui/Pagination'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { useListParams, useSearchBox } from '@/hooks/useListParams'
import { errorMessage } from '@/lib/forms'
import type { Teacher } from '@/types/domain'
import { useClasses, useSubjects } from '../catalog/hooks'
import { AssignmentsDialog } from './AssignmentsDialog'
import { TeacherFormDialog } from './TeacherFormDialog'
import { TemporaryPasswordDialog } from './TemporaryPasswordDialog'

const PAGE_SIZE = 10

export function TeachersPage() {
  const qc = useQueryClient()
  const classes = useClasses()
  const subjects = useSubjects()
  const { params, update } = useListParams()
  const page = Number(params.get('page')) || 1
  const search = params.get('search') ?? ''

  const [searchInput, setSearchInput] = useSearchBox(search, update)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['teachers', { page, search }],
    queryFn: () => teachersApi.list({ page, pageSize: PAGE_SIZE, search }),
    placeholderData: keepPreviousData,
  })

  const [form, setForm] = useState<Teacher | 'new' | null>(null)
  const [assigning, setAssigning] = useState<Teacher | null>(null)
  const [toDelete, setToDelete] = useState<Teacher | null>(null)
  const [toReset, setToReset] = useState<Teacher | null>(null)
  /** Held only until the admin closes the dialog. The password is never kept anywhere else. */
  const [issued, setIssued] = useState<{ name: string; email: string; password: string } | null>(null)

  const deactivate = useMutation({
    mutationFn: (t: Teacher) => teachersApi.update(t.id, { status: 'inactive' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teachers'] }); toast.success('Teacher marked inactive') },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (t: Teacher) => teachersApi.remove(t.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teachers'] }); toast.success('Teacher deleted') },
    onError: (e, t) => {
      if (e instanceof ApiError && e.code === 'TEACHER_HAS_EXAMS') toast.error(e.message, { action: { label: 'Mark inactive', onClick: () => deactivate.mutate(t) } })
      else toast.error(errorMessage(e))
    },
    onSettled: () => setToDelete(null),
  })

  const reset = useMutation({
    mutationFn: (t: Teacher) => teachersApi.resetPassword(t.id).then((r) => ({ t, password: r.temporaryPassword })),
    onSuccess: ({ t, password }) => setIssued({ name: t.name, email: t.email, password }),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setToReset(null),
  })

  const label = (a: Teacher['assignments'][number]) =>
    `${subjects.data?.find((s) => s.id === a.subjectId)?.name ?? 'Subject'} · ${classes.data?.find((c) => c.id === a.classId)?.name ?? 'Class'}`

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Teachers"
        description="Add teachers and choose the classes and subjects each one may write exams for."
        actions={<Button onClick={() => setForm('new')}><Plus className="size-4" aria-hidden="true" /> Add teacher</Button>}
      />
      <div className="relative mb-4 max-w-md">
        <label htmlFor="teacher-search" className="sr-only">Search teachers</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input id="teacher-search" type="search" placeholder="Search by name or email" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className={`${inputClass} pl-9`} />
      </div>

      <DataTable
        caption="Teachers"
        rows={data?.items}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(t) => t.id}
        empty={
          search ? <EmptyState title="No teachers match" description="Try a different name or email." />
                 : <EmptyState title="No teachers yet" description="Add a teacher, then assign their classes and subjects." action={<Button onClick={() => setForm('new')}>Add teacher</Button>} />
        }
        columns={[
          { header: 'Teacher', cell: (t) => (<div><div className="font-medium">{t.name}</div><div className="text-xs text-muted">{t.email}</div></div>) },
          {
            header: 'Teaches',
            cell: (t) =>
              t.assignments.length === 0 ? (
                <span className="text-muted">Nothing assigned</span>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {t.assignments.slice(0, 3).map((a) => <li key={`${a.classId}${a.subjectId}`}><Badge tone="brand">{label(a)}</Badge></li>)}
                  {t.assignments.length > 3 && <li><Badge>+{t.assignments.length - 3} more</Badge></li>}
                </ul>
              ),
          },
          { header: 'Status', cell: (t) => <Badge tone={t.status === 'active' ? 'success' : 'neutral'}>{t.status === 'active' ? 'Active' : 'Inactive'}</Badge> },
          {
            header: 'Actions', srOnlyHeader: true, className: 'w-44',
            cell: (t) => (
              <div className="flex justify-end">
                <IconButton label={`Assign classes and subjects to ${t.name}`} icon={ListChecks} onClick={() => setAssigning(t)} />
                <IconButton label={`Reset password for ${t.name}`} icon={KeyRound} onClick={() => setToReset(t)} />
                <IconButton label={`Edit ${t.name}`} icon={Pencil} onClick={() => setForm(t)} />
                <IconButton label={`Delete ${t.name}`} icon={Trash2} tone="danger" onClick={() => setToDelete(t)} />
              </div>
            ),
          },
        ]}
      />
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(p) => update({ page: p > 1 ? String(p) : undefined })} />}

      {form && (
        <TeacherFormDialog
          teacher={form === 'new' ? null : form}
          onClose={() => setForm(null)}
          onCreated={(c) => { setForm(null); setIssued({ name: c.name, email: c.email, password: c.temporaryPassword }) }}
        />
      )}
      {issued && <TemporaryPasswordDialog {...issued} onClose={() => setIssued(null)} />}
      <ConfirmDialog
        open={!!toReset}
        title={`Reset ${toReset?.name ?? 'teacher'}’s password?`}
        description="A new temporary password is made and shown to you once. Their current password stops working straight away."
        confirmLabel="Reset password"
        loading={reset.isPending}
        onConfirm={() => toReset && reset.mutate(toReset)}
        onCancel={() => setToReset(null)}
      />
      {assigning && <AssignmentsDialog teacher={assigning} onClose={() => setAssigning(null)} />}
      <ConfirmDialog
        open={!!toDelete}
        title={`Delete ${toDelete?.name ?? 'teacher'}?`}
        description="This removes the teacher and their login. If they own exams, you’ll be offered to mark them inactive instead."
        confirmLabel="Delete teacher"
        destructive
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
