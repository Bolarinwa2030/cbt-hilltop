export const USE_MOCK = __USE_MOCK__

// In mock mode requests go to this origin and are answered by MSW in the browser.
const BASE_URL = USE_MOCK ? '' : (import.meta.env.VITE_API_URL ?? '')

export const UNAUTHORIZED_EVENT = 'auth:unauthorized'

const TOKEN_KEY = 'cbt:token'

function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function setToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable: the session just won't survive a reload */
  }
}

export class ApiError extends Error {
  status: number
  code?: string
  /** Per-field messages for 422 responses, keyed by field name. */
  fieldErrors?: Record<string, string>
  constructor(status: number, message: string, code?: string, fieldErrors?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  json?: unknown
  /** Multipart upload (file imports). */
  form?: FormData
}

export async function http<T>(path: string, { json, form, headers, ...init }: RequestOptions = {}): Promise<T> {
  const token = getToken()

  let response: Response
  try {
    response = await fetch(`${BASE_URL || window.location.origin}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && !USE_MOCK && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: form ?? (json !== undefined ? JSON.stringify(json) : undefined),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.', 'NETWORK')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    if (response.status === 401) {
      setToken(null)
      if (!path.startsWith('/auth/login')) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
    }
    throw new ApiError(response.status, body?.message ?? 'Something went wrong.', body?.code, body?.fieldErrors)
  }

  if (path === '/auth/logout') setToken(null)

  if (response.status === 204) return undefined as T

  const data = (await response.json()) as T

  // login and change-password hand back a fresh token
  if (!USE_MOCK && (path === '/auth/login' || path === '/auth/change-password')) {
    const issued = (data as { token?: unknown } | null)?.token
    if (typeof issued === 'string') setToken(issued)
  }

  return data
}