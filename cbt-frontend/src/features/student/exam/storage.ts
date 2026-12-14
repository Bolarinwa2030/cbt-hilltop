/** Answers and flags are also kept on this device, so a refresh or a dropped connection never loses work. */
type Kind = 'pending' | 'flags' | 'index'
const key = (kind: Kind, attemptId: string) => `hilltop-cbt:${kind}:${attemptId}`

export function readStored<T>(kind: Kind, attemptId: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key(kind, attemptId))
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
export function writeStored(kind: Kind, attemptId: string, value: unknown) {
  try { localStorage.setItem(key(kind, attemptId), JSON.stringify(value)) } catch { /* storage full or blocked: carry on */ }
}
export function clearStored(attemptId: string) {
  for (const kind of ['pending', 'flags', 'index'] as Kind[]) {
    try { localStorage.removeItem(key(kind, attemptId)) } catch { /* ignore */ }
  }
}
