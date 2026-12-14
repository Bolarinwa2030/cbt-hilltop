import { Check, Copy, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

/**
 * Shows a temporary password exactly once. Closing the dialog throws it away, so the
 * admin has to pass it on now. It is never stored in the app or written to the console.
 */
export function TemporaryPasswordDialog({ name, email, password, onClose }: { name: string; email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
    } catch { /* clipboard blocked: the password is selectable on screen */ }
  }
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title="Temporary password" description={`Give this to ${name} privately. They’ll be asked to choose their own password when they first log in.`}>
      <div className="space-y-4">
        <dl className="space-y-3 rounded-xl border border-line bg-canvas p-4 text-sm">
          <div><dt className="text-xs font-semibold text-muted">Log in with</dt><dd className="mt-0.5 font-medium">{email}</dd></div>
          <div>
            <dt className="text-xs font-semibold text-muted">Temporary password</dt>
            <dd className="mt-1 flex items-center justify-between gap-3">
              <code aria-label="Temporary password" className="select-all rounded bg-white px-3 py-1.5 font-mono text-lg font-semibold tracking-wider text-brand-900">{password}</code>
              <Button variant="secondary" size="sm" onClick={copy}>
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </dd>
          </div>
        </dl>
        <p role="note" className="flex gap-2 rounded-lg bg-warning-50 px-3 py-2.5 text-sm text-warning-600">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span><strong>This is the only time you’ll see this password.</strong> If it’s lost, use “Reset password” to make a new one.</span>
        </p>
        <div className="flex justify-end"><Button onClick={onClose}>I’ve passed it on</Button></div>
      </div>
    </Modal>
  )
}
