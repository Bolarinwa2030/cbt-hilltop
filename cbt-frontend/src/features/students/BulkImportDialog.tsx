import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { toast } from 'sonner'
import { studentsApi } from '@/api/people'
import { Button } from '@/components/ui/Button'
import { FormError, inputClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { errorMessage } from '@/lib/forms'
import { useClasses } from '../catalog/hooks'
import { buildImportRows, CSV_TEMPLATE, type ImportParse } from './csv'

export function BulkImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const classes = useClasses()
  const [parsed, setParsed] = useState<ImportParse | null>(null)
  const [fileName, setFileName] = useState('')
  const [result, setResult] = useState<{ created: number; errors: { row: number; message: string }[] } | null>(null)

  const ready = parsed?.rows.filter((r) => r.input) ?? []
  const problems = parsed?.rows.filter((r) => !r.input) ?? []

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setResult(null)
    setParsed(buildImportRows(await file.text(), classes.data ?? []))
  }

  const run = useMutation({
    mutationFn: () => studentsApi.bulkCreate(ready.map((r) => r.input!)),
    onSuccess: (r) => {
      setResult(r)
      qc.invalidateQueries({ queryKey: ['students'] })
      qc.invalidateQueries({ queryKey: ['classes'] })
      if (!r.errors.length) toast.success(`${r.created} students imported`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'students-template.csv' })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title="Import students from CSV"
      description="Each row becomes a student, and their password starts as their surname. Class names must match an existing class."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <label htmlFor="csv-file" className="mb-1.5 block text-sm font-medium">CSV file</label>
            <input id="csv-file" type="file" accept=".csv,text/csv" onChange={onFile} className={inputClass} />
          </div>
          <Button variant="secondary" size="sm" className="mt-6" onClick={downloadTemplate}>
            <Download className="size-4" aria-hidden="true" /> Template
          </Button>
        </div>

        <FormError message={parsed?.fileError} />

        {parsed && !parsed.fileError && !result && (
          <>
            <p role="status" className="text-sm">
              <strong>{ready.length}</strong> of {parsed.rows.length} rows in <span className="text-muted">{fileName}</span> are ready.
              {problems.length > 0 && <> <strong className="text-danger-600">{problems.length}</strong> have problems and will be skipped.</>}
            </p>
            {problems.length > 0 && (
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line bg-canvas p-3 text-sm">
                {problems.map((r) => <li key={r.line}><span className="font-medium">Row {r.line}:</span> {r.errors.join(' ')}</li>)}
              </ul>
            )}
          </>
        )}

        {result && (
          <div role="status" className="rounded-lg border border-line bg-canvas p-4 text-sm">
            <p className="font-semibold text-brand-900">{result.created} students imported</p>
            {result.errors.length > 0 && (
              <ul className="mt-2 space-y-1">
                {result.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>{result ? 'Close' : 'Cancel'}</Button>
          {!result && <Button disabled={!ready.length} loading={run.isPending} onClick={() => run.mutate()}>Import {ready.length || ''} students</Button>}
        </div>
      </div>
    </Modal>
  )
}
