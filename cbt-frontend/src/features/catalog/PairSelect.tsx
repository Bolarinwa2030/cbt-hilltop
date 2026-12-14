import { Field, inputClass } from '@/components/ui/Field'
import type { PairOption } from './hooks'

export function PairSelect({ id, label = 'Subject and class', value, onChange, options, error, disabled }: {
  id: string; label?: string; value: string; onChange: (value: string) => void; options: PairOption[]; error?: string; disabled?: boolean
}) {
  return (
    <Field id={id} label={label} error={error} hint={options.length === 0 ? 'No subjects are assigned to you yet. Ask the administrator.' : undefined}>
      {(a) => (
        <select {...a} className={inputClass} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose subject and class</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  )
}
