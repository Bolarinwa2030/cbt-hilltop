import { Shuffle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { inputClass } from '@/components/ui/Field'
import type { Question } from '@/types/domain'

interface Props {
  pairChosen: boolean
  questions: Question[] | undefined
  isLoading: boolean
  selected: string[]
  onChange: (ids: string[]) => void
  marksPerQuestion: number
  error?: string
}

/** Tick questions from the teacher's own bank, or let the app pick N at random. */
export function QuestionPicker({ pairChosen, questions, isLoading, selected, onChange, marksPerQuestion, error }: Props) {
  const [randomCount, setRandomCount] = useState('10')
  const available = questions ?? []
  const chosen = selected.filter((id) => available.some((q) => q.id === id))
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const pickRandom = () => {
    const n = Math.min(available.length, Math.max(1, Math.floor(Number(randomCount)) || 1))
    const copy = [...available]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
    }
    onChange(copy.slice(0, n).map((q) => q.id))
  }

  if (!pairChosen) return <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">Choose a subject and class to see your questions.</p>
  if (isLoading) return <div className="h-24 animate-pulse rounded-lg bg-brand-100" aria-label="Loading questions" role="status" />
  if (available.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">
        You have no questions for this subject and class yet. <Link className="font-semibold text-brand-700 underline" to="/teacher/questions">Add some first</Link>.
      </p>
    )
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Button variant="secondary" size="sm" onClick={() => onChange(available.map((q) => q.id))}>Select all</Button>
        <Button variant="secondary" size="sm" onClick={() => onChange([])}>Clear</Button>
        <div className="ml-auto flex items-end gap-2">
          <div>
            <label htmlFor="random-count" className="mb-1 block text-xs font-medium text-muted">Random pick</label>
            <input id="random-count" type="number" min={1} max={available.length} value={randomCount} onChange={(e) => setRandomCount(e.target.value)} aria-label="Number of questions to pick at random" className={`${inputClass} w-24 py-1.5`} />
          </div>
          <Button variant="secondary" size="sm" onClick={pickRandom}><Shuffle className="size-4" aria-hidden="true" /> Pick at random</Button>
        </div>
      </div>
      <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {available.map((q) => (
          <li key={q.id}>
            <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-brand-50/50">
              <input type="checkbox" checked={selected.includes(q.id)} onChange={() => toggle(q.id)} className="mt-1 size-4 accent-[var(--color-brand-900)]" />
              <span className="line-clamp-2 text-sm">{q.text}</span>
            </label>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-3 text-sm text-muted">
        <strong className="text-ink">{chosen.length}</strong> of {available.length} selected · {chosen.length * marksPerQuestion} marks in total
      </p>
      {error && <p className="mt-1 text-sm text-danger-600">{error}</p>}
    </div>
  )
}
