import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi, type LoginInput } from '@/api/auth'
import { UNAUTHORIZED_EVENT } from '@/api/http'
import type { User } from './types'

type Status = 'loading' | 'authenticated' | 'unauthenticated'

interface AuthContextValue {
  user: User | null
  status: Status
  login: (input: LoginInput) => Promise<User>
  logout: () => Promise<void>
  /** Replace the signed-in user, e.g. after they change their password. */
  updateUser: (user: User) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<Status>('loading')

  // Restore the session on first load.
  useEffect(() => {
    let active = true
    authApi
      .me()
      .then((me) => active && (setUser(me), setStatus(me ? 'authenticated' : 'unauthenticated')))
      .catch(() => active && (setUser(null), setStatus('unauthenticated')))
    return () => {
      active = false
    }
  }, [])

  // Any 401 from the API signs the user out everywhere.
  useEffect(() => {
    const onUnauthorized = () => (setUser(null), setStatus('unauthenticated'))
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const login = useCallback(async (input: LoginInput) => {
    const me = await authApi.login(input)
    setUser(me)
    setStatus('authenticated')
    return me
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      setUser(null)
      setStatus('unauthenticated')
    }
  }, [])

  const updateUser = useCallback((next: User) => setUser(next), [])

  const value = useMemo(() => ({ user, status, login, logout, updateUser }), [user, status, login, logout, updateUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
