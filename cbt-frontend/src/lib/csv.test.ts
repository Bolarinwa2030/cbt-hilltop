import { resultsCsv } from '@/features/results/format'
import type { ResultRow } from '@/types/domain'
import { csvCell, slug, toCsv } from './csv'

describe('csv', () => {
  it('quotes cells with commas, quotes and line breaks', () => {
    expect(csvCell('Bello, Aisha')).toBe('"Bello, Aisha"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
    expect(csvCell(12.5)).toBe('12.5')
    expect(csvCell(null)).toBe('')
  })

  it('defuses spreadsheet formulas in text', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)")
    expect(csvCell('+1234')).toBe("'+1234")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell('-2+3')).toBe("'-2+3")
    expect(csvCell('=HYPERLINK("http://x","click")')).toBe('"\'=HYPERLINK(""http://x"",""click"")"')
  })

  it('does not alter real negative numbers', () => {
    expect(csvCell(-3)).toBe('-3')
  })

  it('writes a header and one line per row', () => {
    expect(toCsv(['a', 'b'], [[1, 'x'], [2, 'y']])).toBe('a,b\r\n1,x\r\n2,y\r\n')
  })

  it('exports results with every column and a hostile name made safe', () => {
    const row: ResultRow = {
      attemptId: 'a1', studentId: 's1', studentName: '=cmd|\' /C calc\'!A0', admissionNo: 'STU/2024/001', score: 6, autoScore: 4, adjusted: true,
      totalMarks: 8, submittedAt: '2030-01-01T10:00:00.000Z', timeTakenSeconds: 750, leftWindowCount: 2,
    }
    const lines = resultsCsv([row]).trim().split('\r\n')
    expect(lines[0]).toBe('Name,Admission no.,Score,Out of,Percent,Adjusted by teacher,Original score,Time taken (min),Left exam window,Submitted at')
    expect(lines[1]!.startsWith("'=cmd")).toBe(true)
    expect(lines[1]).toContain(',6,8,75,Yes,4,12.5,2,2030-01-01T10:00:00.000Z')
  })

  it('makes safe file names', () => {
    expect(slug('SS 3 Biology: Test #1')).toBe('ss-3-biology-test-1')
    expect(slug('???')).toBe('export')
  })
})
