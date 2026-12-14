/**
 * Student names and other text come from users, and spreadsheet programs run cells that start with
 * = + - @ as formulas. Prefix those with an apostrophe so an export can never execute anything.
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const toCsv = (header: string[], rows: (string | number | boolean | null | undefined)[][]) =>
  [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'

export function downloadFile(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  // The BOM makes Excel read accents and non-English names correctly.
  const url = URL.createObjectURL(new Blob(['\uFEFF', content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export'
