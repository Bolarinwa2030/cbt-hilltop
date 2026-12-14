/** Time left, using the server's idea of "now". offsetMs = serverNow - clientNow, measured when the exam was loaded. */
export const remainingMs = (endMs: number, offsetMs: number, nowMs: number) => Math.max(0, endMs - (nowMs + offsetMs))

/** 1:05:09 or 04:09. Rounds up so the display never shows 00:00 while time remains. */
export function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000)
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export type WarningLevel = 'none' | 'five' | 'one'
export const warningLevel = (ms: number): WarningLevel => (ms <= 0 ? 'none' : ms <= 60_000 ? 'one' : ms <= 300_000 ? 'five' : 'none')
