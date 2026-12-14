import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileUp, Lock, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { questionsApi } from '@/api/questions'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { inputClass } from '@/components/ui/Field'
import { Pagination } from '@/components/ui/Pagination'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { useListParams, useSearchBox } from '@/hooks/useListParams'
import { errorMessage } from '@/lib/forms'
import type { Question } from '@/types/domain'
import { useClasses, useSubjects } from '../catalog/hooks'
import { ImportQuestionsDialog } from './ImportQuestionsDialog'
import { letter } from './QuestionFields'
import { QuestionFormDialog } from './QuestionFormDialog'

const PAGE_SIZE = 10

/** Teachers manage their own questions here. Admins see everyone's, read-only. */
export function QuestionsPage() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const isTeacher = user?.role === 'teacher'
  const classes = useClasses()
  const subjects = useSubjects()
  const { params, update, setParams } = useListParams()
  const page = Number(params.get('page')) || 1
  const search = params.get('search') ?? ''
  const subjectId = params.get('subjectId') ?? ''
  const classId = params.get('classId') ?? ''

  const [searchInput, setSearchInput] = useSearchBox(search, update)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['questions', { page, search, subjectId, classId }],
    queryFn: () => questionsApi.list({ page, pageSize: PAGE_SIZE, search, subjectId, classId }),
    placeholderData: keepPreviousData,
  })

  const [form, setForm] = useState<Question | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [toDelete, setToDelete] = useState<Question | null>(null)
  const remove = useMutation({
    mutationFn: (q: Question) => questionsApi.remove(q.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['questions'] }); toast.success('Question deleted') },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setToDelete(null),
  })

  const filtered = !!(search || subjectId || classId)
  const subjectName = (id: string) => subjects.data?.find((s) => s.id === id)?.name ?? ''
  const className = (id: string) => classes.data?.find((c) => c.id === id)?.name ?? ''

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={isTeacher ? 'My questions' : 'Question bank'}
        description={isTeacher ? 'Write questions for the subjects and classes you teach, or import them from a Word document.' : 'Every teacher’s questions, for oversight. Teachers write and edit their own.'}
        actions={isTeacher && (
          <>
            <Button variant="secondary" onClick={() => setImporting(true)}><FileUp className="size-4" aria-hidden="true" /> Import from Word</Button>
            <Button onClick={() => setForm('new')}><Plus className="size-4" aria-hidden="true" /> Add question</Button>
          </>
        )}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <div className="relative">
          <label htmlFor="question-search" className="sr-only">Search questions</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="question-search" type="search" placeholder="Search question text" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className={`${inputClass} pl-9`} />
        </div>
        <div>
          <label htmlFor="question-subject-filter" className="sr-only">Filter by subject</label>
          <select id="question-subject-filter" value={subjectId} onChange={(e) => update({ subjectId: e.target.value, page: undefined })} className={inputClass}>
            <option value="">All subjects</option>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="question-class-filter" className="sr-only">Filter by class</label>
          <select id="question-class-filter" value={classId} onChange={(e) => update({ classId: e.target.value, page: undefined })} className={inputClass}>
            <option value="">All classes</option>
            {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      <DataTable
        caption="Questions"
        rows={data?.items}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        getKey={(q) => q.id}
        empty={
          filtered ? <EmptyState title="No questions match" description="Try different words or clear the filters." action={<Button variant="secondary" onClick={() => (setSearchInput(''), setParams({}, { replace: true }))}>Clear filters</Button>} />
                   : <EmptyState title="No questions yet" description={isTeacher ? 'Add a question, or import a whole set from a Word document.' : 'Teachers haven’t added any questions yet.'} action={isTeacher ? <Button onClick={() => setForm('new')}>Add question</Button> : undefined} />
        }
        columns={[
          { header: 'Question', className: 'max-w-md', cell: (q) => <span className="line-clamp-2">{q.text}</span> },
          { header: 'Subject and class', cell: (q) => <span>{subjectName(q.subjectId)} <span className="text-muted">· {className(q.classId)}</span></span> },
          { header: 'Answer', cell: (q) => { const i = q.options.findIndex((o) => o.id === q.correctOptionId); return <span><strong>{letter(i)}</strong> <span className="text-muted">{q.options[i]?.text}</span></span> } },
          { header: 'Status', cell: (q) => (q.locked ? <Badge tone="warning">Used in an exam</Badge> : <Badge>Editable</Badge>) },
          ...(isTeacher ? [{
            header: 'Actions', srOnlyHeader: true, className: 'w-24',
            cell: (q: Question) => (
              <div className="flex justify-end">
                {q.locked
                  ? <IconButton label="Locked: students have taken an exam using this question" icon={Lock} disabled />
                  : <IconButton label="Edit question" icon={Pencil} onClick={() => setForm(q)} />}
                <IconButton label="Delete question" icon={Trash2} tone="danger" onClick={() => setToDelete(q)} />
              </div>
            ),
          }] : []),
        ]}
      />
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(p) => update({ page: p > 1 ? String(p) : undefined })} />}

      {form && <QuestionFormDialog question={form === 'new' ? null : form} onClose={() => setForm(null)} />}
      {importing && <ImportQuestionsDialog onClose={() => setImporting(false)} />}
      <ConfirmDialog
        open={!!toDelete}
        title="Delete this question?"
        description="This can’t be undone. A question that is part of an exam can’t be deleted until you remove it from the exam."
        confirmLabel="Delete question"
        destructive
        loading={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
