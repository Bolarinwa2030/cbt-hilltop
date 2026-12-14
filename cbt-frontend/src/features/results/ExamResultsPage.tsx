import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Lock, LockOpen, Search } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { resultsApi } from '@/api/results'
import { FullPageLoader } from '@/components/FullPageLoader'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { inputClass } from '@/components/ui/Field'
import { Badge, EmptyState, PageHeader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { downloadFile, slug } from '@/lib/csv'
import { cn } from '@/lib/cn'
import { errorMessage } from '@/lib/forms'
import type { Exam } from '@/types/domain'
import { ExamStatusBadge } from '../exams/ExamStatusBadge'
import { AttemptDialog } from './AttemptDialog'
import { CorrectKeyDialog } from './CorrectKeyDialog'
import { formatDuration, percentOf, resultsCsv } from './format'
import { DistributionChart, LiveProgressPanel, SummaryCards } from './ResultsParts'

type Tab = 'students' | 'questions'

function adjustNoteFor(exam: Exam, isAdmin: boolean) {
  if (isAdmin) return 'Only the teacher who set the exam can adjust scores.'
  if (exam.resultsFinalized) return 'Results are finalized, so scores can’t be changed. Ask the administrator to reopen them.'
  if (exam.phase !== 'closed') return 'Scores can be adjusted after the exam closes.'
  return undefined
}

export function ExamResultsPage() {
  const { examId } = useParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const isAdmin = user?.role === 'admin'
  const base = isAdmin ? '/admin' : '/teacher'
  const [tab, setTab] = useState<Tab>('students')
  const [search, setSearch] = useState('')
  const [openAttempt, setOpenAttempt] = useState<string | null>(null)
  const [fixQuestion, setFixQuestion] = useState<string | null>(null)
  const [finalizing, setFinalizing] = useState(false)

  const results = useQuery({
    queryKey: ['results', examId],
    queryFn: () => resultsApi.forExam(examId!),
    refetchInterval: (q) => (q.state.data?.exam.phase === 'open' ? 10_000 : false),
  })
  const isOpen = results.data?.exam.phase === 'open'
  const progress = useQuery({ queryKey: ['results', examId, 'progress'], queryFn: () => resultsApi.progress(examId!), enabled: !!isOpen, refetchInterval: 5000 })
  const stats = useQuery({ queryKey: ['results', examId, 'stats'], queryFn: () => resultsApi.questionStats(examId!), enabled: tab === 'questions' })

  const lock = useMutation({
    mutationFn: (finalize: boolean) => (finalize ? resultsApi.finalize(examId!) : resultsApi.unfinalize(examId!)),
    onSuccess: (_, finalize) => {
      for (const key of ['results', 'exams', 'exam']) qc.invalidateQueries({ queryKey: [key] })
      toast.success(finalize ? 'Results finalized' : 'Results reopened')
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setFinalizing(false),
  })

  if (results.isLoading) return <FullPageLoader label="Loading results" />
  if (results.error || !results.data) {
    return <div role="alert" className="mx-auto max-w-lg py-16 text-center"><p className="font-semibold text-brand-900">We couldn’t find those results</p><Link to={`${base}/results`} className="mt-3 inline-block font-semibold text-brand-700 underline">Back to results</Link></div>
  }

  const { exam, summary, rows } = results.data
  const canEdit = !isAdmin && exam.phase === 'closed' && !exam.resultsFinalized
  const shown = rows.filter((r) => `${r.studentName} ${r.admissionNo}`.toLowerCase().includes(search.trim().toLowerCase()))

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') setTab((t) => (t === 'students' ? 'questions' : 'students'))
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={exam.title}
        description={`${exam.subjectName} · ${exam.className}`}
        actions={
          <>
            <Button variant="secondary" disabled={rows.length === 0} onClick={() => downloadFile(`${slug(exam.title)}-results.csv`, resultsCsv(rows))}>
              <Download className="size-4" aria-hidden="true" /> Export CSV
            </Button>
            {isAdmin && exam.phase === 'closed' && (exam.resultsFinalized
              ? <Button variant="secondary" loading={lock.isPending} onClick={() => lock.mutate(false)}><LockOpen className="size-4" aria-hidden="true" /> Reopen results</Button>
              : <Button onClick={() => setFinalizing(true)}><Lock className="size-4" aria-hidden="true" /> Finalize results</Button>)}
          </>
        }
      />
      <div className="-mt-4 mb-6 flex flex-wrap items-center gap-3">
        <ExamStatusBadge exam={exam} />
        {exam.resultsFinalized && <Badge tone="brand">Finalized</Badge>}
        <Link to={`${base}/results`} className="text-sm font-semibold text-brand-700 underline">Back to results</Link>
      </div>

      <div className="space-y-5">
        {isOpen && <LiveProgressPanel progress={progress.data} />}
        <SummaryCards summary={summary} passMark={exam.passMark} />
        {summary.submitted > 0 && <DistributionChart distribution={summary.distribution} />}

        <div>
          <div role="tablist" aria-label="Result details" onKeyDown={onTabKey} className="flex gap-1 border-b border-line">
            {(['students', 'questions'] as Tab[]).map((t) => (
              <button
                key={t}
                role="tab"
                id={`tab-${t}`}
                aria-selected={tab === t}
                aria-controls={`panel-${t}`}
                tabIndex={tab === t ? 0 : -1}
                onClick={() => setTab(t)}
                className={cn('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold', tab === t ? 'border-brand-900 text-brand-900' : 'border-transparent text-muted hover:text-brand-900')}
              >
                {t === 'students' ? 'Students' : 'Questions'}
              </button>
            ))}
          </div>

          {tab === 'students' ? (
            <div role="tabpanel" id="panel-students" aria-labelledby="tab-students" className="pt-4">
              <div className="relative mb-4 max-w-md">
                <label htmlFor="result-search" className="sr-only">Search students</label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="result-search" type="search" placeholder="Search by name or admission number" value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputClass} pl-9`} />
              </div>
              <DataTable
                caption="Student results"
                rows={shown}
                getKey={(r) => r.attemptId}
                empty={<EmptyState title={rows.length ? 'No students match' : 'No submissions yet'} description={rows.length ? undefined : 'Results appear here as students submit.'} />}
                columns={[
                  { header: 'Student', cell: (r) => (<div><div className="font-medium">{r.studentName}</div><div className="text-xs text-muted tabular-nums">{r.admissionNo}</div></div>) },
                  {
                    header: 'Score', className: 'tabular-nums whitespace-nowrap',
                    cell: (r) => (<span>{r.score} / {r.totalMarks}{r.adjusted && <> <Badge tone="warning">Adjusted<span className="sr-only"> from {r.autoScore}</span></Badge></>}</span>),
                  },
                  { header: 'Percent', cell: (r) => `${percentOf(r.score, r.totalMarks)}%`, className: 'tabular-nums' },
                  { header: 'Time taken', cell: (r) => formatDuration(r.timeTakenSeconds), className: 'whitespace-nowrap' },
                  { header: 'Left window', cell: (r) => (r.leftWindowCount > 0 ? <Badge tone="warning">{r.leftWindowCount} {r.leftWindowCount === 1 ? 'time' : 'times'}</Badge> : <span className="text-muted">None</span>) },
                  { header: 'Actions', srOnlyHeader: true, className: 'w-20 text-right', cell: (r) => <Button variant="ghost" size="sm" aria-label={`View ${r.studentName}’s result`} onClick={() => setOpenAttempt(r.attemptId)}>View</Button> },
                ]}
              />
            </div>
          ) : (
            <div role="tabpanel" id="panel-questions" aria-labelledby="tab-questions" className="pt-4">
              <p className="mb-3 text-sm text-muted">Questions that few students got right may be unclear or have the wrong answer marked.</p>
              <DataTable
                caption="Results by question"
                rows={stats.data}
                isLoading={stats.isLoading}
                error={stats.error}
                onRetry={stats.refetch}
                getKey={(q) => q.questionId}
                empty={<EmptyState title="No questions" />}
                columns={[
                  { header: 'Question', className: 'max-w-md', cell: (q) => <span className="line-clamp-2">{q.text}</span> },
                  { header: 'Answered', cell: (q) => q.answered, className: 'tabular-nums' },
                  { header: 'Got it right', cell: (q) => (<span className="tabular-nums">{q.correct} <span className="text-muted">({q.percentCorrect}%)</span></span>), className: 'whitespace-nowrap' },
                  { header: 'Check', cell: (q) => (summary.submitted > 0 && q.percentCorrect < 40 ? <Badge tone="warning">Review this question</Badge> : null) },
                  ...(canEdit ? [{ header: 'Actions', srOnlyHeader: true, className: 'w-44 text-right', cell: (q: { questionId: string }) => <Button variant="ghost" size="sm" onClick={() => setFixQuestion(q.questionId)}>Correct answer key</Button> }] : []),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {openAttempt && <AttemptDialog attemptId={openAttempt} exam={exam} canAdjust={canEdit} adjustNote={adjustNoteFor(exam, isAdmin)} onClose={() => setOpenAttempt(null)} />}
      {fixQuestion && <CorrectKeyDialog examId={exam.id} questionId={fixQuestion} onClose={() => setFixQuestion(null)} />}
      <ConfirmDialog
        open={finalizing}
        title="Finalize these results?"
        description="Teachers will no longer be able to adjust scores or correct the answer key. You can reopen the results later if something needs fixing."
        confirmLabel="Finalize results"
        loading={lock.isPending}
        onConfirm={() => lock.mutate(true)}
        onCancel={() => setFinalizing(false)}
      />
    </div>
  )
}
