const formatter = new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' })
const dayFormatter = new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const formatDateTime = (iso: string) => formatter.format(new Date(iso))
export const formatDay = (iso: string) => dayFormatter.format(new Date(iso))

const pad = (n: number) => String(n).padStart(2, '0')

/** ISO string -> value for <input type="datetime-local"> in the viewer's own time zone. */
export function toLocalInput(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** datetime-local value -> ISO string, or '' when empty or invalid. */
export function fromLocalInput(value: string) {
  const d = new Date(value)
  return value && !Number.isNaN(d.getTime()) ? d.toISOString() : ''
}
