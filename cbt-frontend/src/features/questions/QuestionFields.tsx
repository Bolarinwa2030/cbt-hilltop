import { Plus, Trash2 } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/Button'
import { Field, inputClass } from '@/components/ui/Field'

export interface DraftQuestion { text: string; options: string[]; correctIndex: number | null }
export const emptyDraft = (): DraftQuestion => ({ text: '', options: ['', '', '', ''], correctIndex: null })
export const letter = (i: number) => String.fromCharCode(65 + i)

export function validateDraft(d: DraftQuestion): Record<string, string> {
  const errors: Record<string, string> = {}
  const options = d.options.map((o) => o.trim())
  if (!d.text.trim()) errors.text = 'Enter the question.'
  if (options.length < 2) errors.options = 'A question needs at least 2 options.'
  else if (options.some((o) => !o)) errors.options = 'Fill in every option, or remove the empty ones.'
  else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) errors.options = 'Options must be different from each other.'
  if (d.correctIndex === null) errors.correctIndex = 'Choose the correct answer.'
  return errors
}

/** One question: text, 2 to 5 options, and which one is correct. Used by the add dialog and the Word-import review. */
export function QuestionFields({ value, onChange, errors = {}, idPrefix }: { value: DraftQuestion; onChange: (v: DraftQuestion) => void; errors?: Record<string, string>; idPrefix: string }) {
  const setOption = (i: number, text: string) => onChange({ ...value, options: value.options.map((o, j) => (j === i ? text : o)) })
  const removeOption = (i: number) =>
    onChange({
      ...value,
      options: value.options.filter((_, j) => j !== i),
      correctIndex: value.correctIndex === null || value.correctIndex === i ? null : value.correctIndex > i ? value.correctIndex - 1 : value.correctIndex,
    })
  const optionsError = errors.options ?? errors.correctIndex

  return (
    <div className="space-y-4">
      <Field id={`${idPrefix}-text`} label="Question" error={errors.text}>
        {(a) => <textarea {...a} rows={3} className={inputClass} value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} />}
      </Field>
      <fieldset aria-describedby={optionsError ? `${idPrefix}-options-error` : undefined}>
        <legend className="mb-1.5 text-sm font-medium">Options <span className="font-normal text-muted">(select the correct answer)</span></legend>
        <div className="space-y-2">
          {value.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${idPrefix}-correct`}
                aria-label={`Option ${letter(i)} is the correct answer`}
                checked={value.correctIndex === i}
                onChange={() => onChange({ ...value, correctIndex: i })}
                className="size-4 accent-[var(--color-brand-900)]"
              />
              <span aria-hidden="true" className="w-5 text-sm font-semibold text-muted">{letter(i)}</span>
              <input
                aria-label={`Option ${letter(i)}`}
                value={option}
                onChange={(e) => setOption(i, e.target.value)}
                className={inputClass}
                aria-invalid={!!errors.options && !option.trim()}
              />
              {value.options.length > 2 && <IconButton label={`Remove option ${letter(i)}`} icon={Trash2} onClick={() => removeOption(i)} />}
            </div>
          ))}
        </div>
        {optionsError && <p id={`${idPrefix}-options-error`} className="mt-1.5 text-sm text-danger-600">{optionsError}</p>}
        {value.options.length < 5 && (
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => onChange({ ...value, options: [...value.options, ''] })}>
            <Plus className="size-4" aria-hidden="true" /> Add option
          </Button>
        )}
      </fieldset>
    </div>
  )
}
