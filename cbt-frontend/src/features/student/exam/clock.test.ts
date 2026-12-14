import { formatClock, remainingMs, warningLevel } from './clock'

describe('exam clock', () => {
  it('counts down against the server’s clock, not the browser’s', () => {
    const end = Date.parse('2030-01-01T10:00:00Z')
    // browser clock is 5 minutes slow: server now = client now + 5 min
    const offset = 5 * 60_000
    const clientNow = Date.parse('2030-01-01T09:50:00Z')
    expect(remainingMs(end, offset, clientNow)).toBe(5 * 60_000)
    expect(remainingMs(end, 0, clientNow)).toBe(10 * 60_000) // without correction it would be wrong
  })

  it('never goes below zero', () => {
    expect(remainingMs(1000, 0, 5000)).toBe(0)
  })

  it('formats minutes and hours, rounding up so 00:00 only shows at zero', () => {
    expect(formatClock(30 * 60_000)).toBe('30:00')
    expect(formatClock(65 * 60_000 + 9_000)).toBe('1:05:09')
    expect(formatClock(59_001)).toBe('01:00')
    expect(formatClock(1)).toBe('00:01')
    expect(formatClock(0)).toBe('00:00')
  })

  it('warns at five minutes and one minute', () => {
    expect(warningLevel(10 * 60_000)).toBe('none')
    expect(warningLevel(5 * 60_000)).toBe('five')
    expect(warningLevel(61_000)).toBe('five')
    expect(warningLevel(60_000)).toBe('one')
    expect(warningLevel(0)).toBe('none')
  })
})
