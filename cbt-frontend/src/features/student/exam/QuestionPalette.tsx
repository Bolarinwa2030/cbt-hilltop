import { Flag } from 'lucide-react'
import { cn } from '@/lib/cn'

interface Props {
  questions: { id: string }[]
  answers: Record<string, string>
  flagged: string[]
  index: number
  onGo: (i: number) => void
}

/** Jump to any question. State is shown with fill, outline and a flag icon, never colour alone. */
export function QuestionPalette({ questions, answers, flagged, index, onGo }: Props) {
  return (
    <nav aria-label="Question navigator">
      <ol className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5">
        {questions.map((q, i) => {
          const answered = !!answers[q.id]
          const isFlagged = flagged.includes(q.id)
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-current={i === index ? 'step' : undefined}
                aria-label={`Question ${i + 1}, ${answered ? 'answered' : 'not answered'}${isFlagged ? ', flagged for review' : ''}`}
                className={cn(
                  'relative grid h-10 w-full place-items-center rounded-lg border-2 text-sm font-semibold tabular-nums',
                  answered ? 'border-brand-900 bg-brand-900 text-white' : 'border-line bg-white text-brand-900 hover:border-brand-200',
                  i === index && 'ring-2 ring-accent-500 ring-offset-2',
                )}
              >
                {i + 1}
                {isFlagged && <Flag className="absolute -right-1.5 -top-1.5 size-4 fill-accent-500 text-accent-600" aria-hidden="true" />}
              </button>
            </li>
          )
        })}
      </ol>
      <ul className="mt-4 space-y-1.5 text-xs text-muted">
        <li className="flex items-center gap-2"><span className="size-3.5 rounded border-2 border-brand-900 bg-brand-900" aria-hidden="true" /> Answered</li>
        <li className="flex items-center gap-2"><span className="size-3.5 rounded border-2 border-line bg-white" aria-hidden="true" /> Not answered</li>
        <li className="flex items-center gap-2"><Flag className="size-3.5 fill-accent-500 text-accent-600" aria-hidden="true" /> Flagged for review</li>
      </ul>
    </nav>
  )
}
