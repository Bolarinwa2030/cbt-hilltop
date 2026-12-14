import { Badge } from '@/components/ui/misc'
import type { Exam } from '@/types/domain'

export function ExamStatusBadge({ exam }: { exam: Pick<Exam, 'status' | 'phase'> }) {
  switch (exam.status) {
    case 'draft': return <Badge>Draft</Badge>
    case 'pending_approval': return <Badge tone="warning">Awaiting approval</Badge>
    case 'rejected': return <Badge tone="danger">Needs changes</Badge>
    case 'approved':
      return exam.phase === 'open' ? <Badge tone="success">Open now</Badge> : exam.phase === 'closed' ? <Badge>Closed</Badge> : <Badge tone="brand">Scheduled</Badge>
  }
}
