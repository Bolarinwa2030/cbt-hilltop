import type { SchoolClass, StudentInput } from '@/types/domain'

/** Small RFC 4180 parser: quoted fields, escaped quotes, CRLF, BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.some((f) => f.trim() !== '')) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((f) => f.trim() !== '')) rows.push(row)
  return rows
}

export const MAX_IMPORT_ROWS = 500
export const CSV_TEMPLATE = 'surname,first name,class,gender,email,parent name,parent phone\nBello,Aisha,JSS 1A,female,,Mrs Bello,08031234567\n'

export interface ImportRow {
  line: number
  input?: StudentInput
  errors: string[]
}
export interface ImportParse {
  rows: ImportRow[]
  fileError?: string
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const emailPattern = /^\S+@\S+\.\S+$/

export function buildImportRows(text: string, classes: SchoolClass[]): ImportParse {
  const table = parseCsv(text)
  if (table.length < 2) return { rows: [], fileError: 'The file has no student rows. Use the template as a guide.' }
  if (table.length - 1 > MAX_IMPORT_ROWS) return { rows: [], fileError: `Import up to ${MAX_IMPORT_ROWS} students at a time.` }

  const header = table[0]!.map(norm)
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h))
  const idx = {
    surname: col('surname', 'lastname', 'familyname'), first: col('firstname', 'givenname', 'othernames'), cls: col('class'),
    gender: col('gender', 'sex'), email: col('email'), pn: col('parentname'), pp: col('parentphone'),
  }
  const labels = { surname: 'surname', first: 'first name', cls: 'class', gender: 'gender' }
  const missing = (['surname', 'first', 'cls', 'gender'] as const).filter((k) => idx[k] < 0)
  if (missing.length) return { rows: [], fileError: `The first row must include these columns: ${missing.map((m) => labels[m]).join(', ')}.` }

  const seen = new Set<string>()
  const rows = table.slice(1).map((cells, i): ImportRow => {
    const get = (n: number) => (n >= 0 ? (cells[n] ?? '').trim() : '')
    const errors: string[] = []
    const surname = get(idx.surname), firstName = get(idx.first), email = get(idx.email).toLowerCase()
    const cls = classes.find((c) => norm(c.name) === norm(get(idx.cls)))
    const g = get(idx.gender).toLowerCase()
    const gender = ['f', 'female'].includes(g) ? 'female' : ['m', 'male'].includes(g) ? 'male' : undefined

    if (surname.length < 2) errors.push('Surname is missing.')
    if (firstName.length < 2) errors.push('First name is missing.')
    if (email) {
      if (!emailPattern.test(email)) errors.push('Email is not valid.')
      else if (seen.has(email)) errors.push('This email appears earlier in the file.')
      seen.add(email)
    }
    if (!cls) errors.push(`Class “${get(idx.cls)}” doesn’t exist.`)
    if (!gender) errors.push('Gender must be female or male.')

    return {
      line: i + 2,
      errors,
      input: errors.length ? undefined : { surname, firstName, classId: cls!.id, gender: gender!, email: email || undefined, parentName: get(idx.pn) || undefined, parentPhone: get(idx.pp) || undefined },
    }
  })
  return { rows }
}
