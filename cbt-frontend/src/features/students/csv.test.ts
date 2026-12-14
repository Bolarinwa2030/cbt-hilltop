import type { SchoolClass } from '@/types/domain'
import { buildImportRows, parseCsv } from './csv'

const classes: SchoolClass[] = [{ id: 'c1', name: 'JSS 1A', studentCount: 0 }, { id: 'c2', name: 'SS 3 Science', studentCount: 0 }]

describe('parseCsv', () => {
  it('handles quotes, commas inside quotes, CRLF and a BOM', () => {
    const rows = parseCsv('\uFEFFname,note\r\n"Bello, Aisha","said ""hi"""\r\n')
    expect(rows).toEqual([['name', 'note'], ['Bello, Aisha', 'said "hi"']])
  })
})

describe('buildImportRows', () => {
  const header = 'Surname,First Name,Class,Gender,Email,Parent Name,Parent Phone\n'

  it('accepts valid rows and matches classes ignoring case and spacing', () => {
    const { rows } = buildImportRows(`${header}Bello,Aisha,jss1a,F,A@x.com,Mrs Bello,0803\n`, classes)
    expect(rows[0]!.errors).toEqual([])
    expect(rows[0]!.input).toMatchObject({ surname: 'Bello', firstName: 'Aisha', email: 'a@x.com', classId: 'c1', gender: 'female', parentName: 'Mrs Bello' })
  })

  it('does not need an email, since students log in with their admission number', () => {
    const { rows } = buildImportRows(`${header}Bello,Aisha,JSS 1A,female,,,\n`, classes)
    expect(rows[0]!.errors).toEqual([])
    expect(rows[0]!.input?.email).toBeUndefined()
  })

  it('works with only the four required columns, in any order', () => {
    const { rows, fileError } = buildImportRows('Gender,Class,First name,Surname\nm,SS 3 Science,Tunde,Ojo\n', classes)
    expect(fileError).toBeUndefined()
    expect(rows[0]!.input).toMatchObject({ surname: 'Ojo', firstName: 'Tunde', gender: 'male', classId: 'c2' })
  })

  it('reports every problem on a row, with the real line number', () => {
    const { rows } = buildImportRows(`${header}A,,Nowhere,x,not-an-email,,\n`, classes)
    expect(rows[0]!.line).toBe(2)
    expect(rows[0]!.input).toBeUndefined()
    expect(rows[0]!.errors).toHaveLength(5)
  })

  it('flags a repeated email inside the file', () => {
    const { rows } = buildImportRows(`${header}One,Ann,JSS 1A,f,a@x.com,,\nTwo,Ben,JSS 1A,m,a@x.com,,\n`, classes)
    expect(rows[1]!.errors[0]).toMatch(/earlier in the file/)
  })

  it('explains a missing column or empty file', () => {
    expect(buildImportRows('surname,first name\nBello,Aisha\n', classes).fileError).toMatch(/class, gender/)
    expect(buildImportRows('name,email,class,gender\nAisha Bello,a@x.com,JSS 1A,f\n', classes).fileError).toMatch(/surname, first name/)
    expect(buildImportRows('surname,first name,class,gender\n', classes).fileError).toMatch(/no student rows/)
  })
})
