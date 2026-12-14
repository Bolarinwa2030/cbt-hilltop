import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { studentsApi } from '@/api/people'
import { ApiError } from '@/api/http'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { inputClass } from '@/components/ui/Field'
import { Pagination } from '@/components/ui/Pagination'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { useListParams, useSearchBox } from '@/hooks/useListParams'
import { errorMessage } from '@/lib/forms'
import type { Student } from '@/types/domain'
import { useClasses } from '../catalog/hooks'
import { BulkImportDialog } from './BulkImportDialog'
import { StudentFormDialog } from './StudentFormDialog'

const PAGE_SIZE = 10

export function StudentsPage() {
  const qc = useQueryClient()
  const classes = useClasses()
  const { params, update, setParams } = useListParams()
  const page = Number(params.get('page')) || 1
  const search = params.get('search') ?? ''
  const classId = params.get('classId') ?? ''
  const status = params.get('status') ?? ''

  const [searchInput, setSearchInput] = useSearchBox(search, update)

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['students', { page, search, classId, status }],
    queryFn: () => studentsApi.list({ page, pageSize: PAGE_SIZE, search, classId, status }),
    placeholderData: keepPreviousData,
  })

  const [form, setForm] = useState<Student | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [toDelete, setToDelete] = useState<Student | null>(null)
  const [toReset, setToReset] = useState<Student | null>(null)

  const deactivate = useMutation({
    mutationFn: (s: Student) => studentsApi.update(s.id, { status: 'inactive' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); toast.success('Student marked inactive') },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (s: Student) => studentsApi.remove(s.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); qc.invalidateQueries({ queryKey: ['classes'] }); toast.success('Student deleted') },
    onError: (e, s) => {
      if (e instanceof ApiError && e.code === 'STUDENT_HAS_RECORDS') {
        toast.error(e.message, { action: { label: 'Mark inactive', onClick: () => deactivate.mutate(s) } })
      } else toast.error(errorMessage(e))
    },
    onSettled: () => setToDelete(null),
  })

  const reset = useMutation({
    mutationFn: (s: Student) => studentsApi.resetPassword(s.id),
    onSuccess: (_, s) => toast.success(`${s.name}’s password is now their surname`),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setToReset(null),
  })

  const filtered = !!(search || classId || status)

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Students"
        description="Register students, keep their details up to date, and import a whole class from a spreadsheet."
        actions={
          <>
            <Button variant="secondary" onClick={() => setImporting(true)}><Upload className="size-4" aria-hidden="true" /> Import CSV</Button>
            <Button onClick={() => setForm('new')}><Plus className="size-4" aria-hidden="true" /> Register student</Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
        <div className="relative">
          <label htmlFor="student-search" className="sr-only">Search students</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="student-search"
            type="search"
            placeholder="Search by name or admission number"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className={`${inputClass} pl-9`}
          />
        </div>
        <div>
          <label htmlFor="student-class-filter" className="sr-only">Filter by class</label>
          <select id="student-class-filter" value={classId} onChange={(e) => update({ classId: e.target.value, page: undefined })} className={inputClass}>
            <option value="">All classes</option>
            {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="student-status-filter" className="sr-only">Filter by status</label>
          <select id="student-status-filter" value={status} onChange={(e) => update({ status: e.target.value, page: undefined })} className={inputClass}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      <div className={isFetching && !isLoading ? 'opacity-70 transition-opacity' : undefined}>
        <DataTable
          caption="Students"
          rows={data?.items}
          isLoading={isLoading}
          error={error}
          onRetry={refetch}
          getKey={(s) => s.id}
          empty={
            filtered ? (
              <EmptyState title="No students match" description="Try a different name or clear the filters." action={<Button variant="secondary" onClick={() => (setSearchInput(''), setParams({}, { replace: true }))}>Clear filters</Button>} />
            ) : (
              <EmptyState title="No students yet" description="Register one student, or import a class from a CSV file." action={<Button onClick={() => setForm('new')}>Register student</Button>} />
            )
          }
          columns={[
            { header: 'Student', cell: (s) => (<div><div className="font-medium">{s.name}</div>{s.email && <div className="text-xs text-muted">{s.email}</div>}</div>) },
            { header: 'Admission no.', cell: (s) => s.admissionNo, className: 'tabular-nums' },
            { header: 'Class', cell: (s) => s.className },
            { header: 'Gender', cell: (s) => <span className="capitalize">{s.gender}</span> },
            { header: 'Status', cell: (s) => <Badge tone={s.status === 'active' ? 'success' : 'neutral'}>{s.status === 'active' ? 'Active' : 'Inactive'}</Badge> },
            {
              header: 'Actions', srOnlyHeader: true, className: 'w-32',
              cell: (s) => (
                <div className="flex justify-end">
                  <IconButton label={`Reset password for ${s.name}`} icon={KeyRound} onClick={() => setToReset(s)} />
                  <IconButton label={`Edit ${s.name}`} icon={Pencil} onClick={() => setForm(s)} />
                  <IconButton label={`Delete ${s.name}`} icon={Trash2} tone="danger" onClick={() => setToDelete(s)} />
                </div>
              ),
            },
          ]}
        />
      </div>
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(p) => update({ page: p > 1 ? String(p) : undefined })} />}

      {form && <StudentFormDialog student={form === 'new' ? null : form} onClose={() => setForm(null)} />}
      {importing && <BulkImportDialog onClose={() => setImporting(false)} />}
      <ConfirmDialog
        open={!!toReset}
        title={`Reset ${toReset?.name ?? 'student'}’s password?`}
        description="Their password goes back to their surname, and any password they chose stops working. Use this when a student has forgotten it."
        confirmLabel="Reset password"
        loading={reset.isPending}
        onConfirm={() => toReset && reset.mutate(toReset)}
        onCancel={() => setToReset(null)}
      />
      <ConfirmDialog
        open={!!toDelete}
        title={`Delete ${toDelete?.name ?? 'student'}?`}
        description="This removes the student and their login. If they already have exam records, you’ll be offered to mark them inactive instead."
        confirmLabel="Delete student"
        destructive
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
