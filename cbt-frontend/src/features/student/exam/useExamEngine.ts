import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '@/api/http'
import { studentApi } from '@/api/student'
import type { AttemptSession } from '@/types/domain'
import { remainingMs, warningLevel } from './clock'
import { clearStored, readStored, writeStored } from './storage'

export type SaveState = 'saved' | 'saving' | 'offline' | 'error'

/**
 * Everything the exam screen needs that isn't drawing: answers, flags, navigation, the countdown,
 * saving answers reliably, submitting, and noticing when the student leaves the window.
 */
export function useExamEngine(session: AttemptSession, onFinished: (submittedAt?: string) => void) {
  const { attemptId, questions } = session
  const endMs = Date.parse(session.endsAt)
  const [offsetMs] = useState(() => Date.parse(session.serverNow) - Date.now())

  /* ---- answers (server copy + anything not yet saved from this device) ---- */
  const pending = useRef<Record<string, string | null>>(readStored('pending', attemptId, {}))
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const merged: Record<string, string> = { ...session.answers }
    for (const [qid, value] of Object.entries(pending.current)) {
      if (value === null) delete merged[qid]
      else merged[qid] = value
    }
    return merged
  })
  const [flagged, setFlagged] = useState<string[]>(() => readStored('flags', attemptId, []))
  const [index, setIndexState] = useState(() => Math.min(readStored('index', attemptId, 0), questions.length - 1))
  const [saveState, setSaveState] = useState<SaveState>(Object.keys(pending.current).length ? 'saving' : 'saved')

  const finished = useRef(false)
  const finish = useCallback((submittedAt?: string) => {
    if (finished.current) return
    finished.current = true
    clearStored(attemptId)
    onFinished(submittedAt)
  }, [attemptId, onFinished])

  /* ---- saving: one request at a time, keep going until nothing is pending, retry with backoff ---- */
  const inFlight = useRef<Promise<boolean> | null>(null)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const retryDelay = useRef(3000)

  const flush = useCallback((): Promise<boolean> => {
    if (inFlight.current) return inFlight.current
    const run = async (): Promise<boolean> => {
      clearTimeout(retryTimer.current)
      for (;;) {
        const entry = Object.entries(pending.current)[0]
        if (!entry) {
          retryDelay.current = 3000
          setSaveState('saved')
          return true
        }
        const [qid, value] = entry
        setSaveState('saving')
        try {
          await studentApi.saveAnswer(attemptId, qid, value)
          if (pending.current[qid] === value) delete pending.current[qid] // unchanged while sending
          writeStored('pending', attemptId, pending.current)
        } catch (e) {
          if (e instanceof ApiError && e.code === 'ATTEMPT_CLOSED') { finish(); return false }
          setSaveState(e instanceof ApiError && e.status === 0 ? 'offline' : 'error')
          retryTimer.current = setTimeout(() => void flush(), retryDelay.current)
          retryDelay.current = Math.min(retryDelay.current * 2, 15_000)
          return false
        }
      }
    }
    inFlight.current = run().finally(() => { inFlight.current = null })
    return inFlight.current
  }, [attemptId, finish])

  useEffect(() => {
    if (Object.keys(pending.current).length) void flush() // send anything left over from before a refresh
    const online = () => void flush()
    window.addEventListener('online', online)
    return () => { window.removeEventListener('online', online); clearTimeout(retryTimer.current) }
  }, [flush])

  const select = useCallback((questionId: string, optionId: string | null) => {
    setAnswers((a) => {
      const next = { ...a }
      if (optionId === null) delete next[questionId]
      else next[questionId] = optionId
      return next
    })
    pending.current[questionId] = optionId
    writeStored('pending', attemptId, pending.current)
    void flush()
  }, [attemptId, flush])

  const toggleFlag = useCallback((questionId: string) => {
    setFlagged((f) => {
      const next = f.includes(questionId) ? f.filter((x) => x !== questionId) : [...f, questionId]
      writeStored('flags', attemptId, next)
      return next
    })
  }, [attemptId])

  const setIndex = useCallback((i: number) => {
    const clamped = Math.max(0, Math.min(questions.length - 1, i))
    setIndexState(clamped)
    writeStored('index', attemptId, clamped)
  }, [attemptId, questions.length])

  /* ---- countdown ---- */
  const [remaining, setRemaining] = useState(() => remainingMs(endMs, offsetMs, Date.now()))
  useEffect(() => {
    const tick = () => setRemaining(remainingMs(endMs, offsetMs, Date.now()))
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [endMs, offsetMs])

  /* ---- submitting ---- */
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const submit = useCallback(async (reason: 'manual' | 'expired') => {
    setSubmitting(true)
    setSubmitError(null)
    const saved = await flush()
    if (finished.current) return
    if (!saved && reason === 'manual') {
      setSubmitting(false)
      setSubmitError('We couldn’t save your latest answers. Check your connection and try again.')
      return
    }
    try {
      finish((await studentApi.submit(attemptId)).submittedAt)
    } catch (e) {
      if (reason === 'expired') finish() // time is up; the server closes the attempt by itself
      else setSubmitError(e instanceof ApiError ? e.message : 'We couldn’t submit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }, [attemptId, finish, flush])

  const expiredOnce = useRef(false)
  useEffect(() => {
    if (remaining <= 0 && !expiredOnce.current) {
      expiredOnce.current = true
      void submit('expired')
    }
  }, [remaining, submit])

  /* ---- leaving the window, and accidental page close ---- */
  const [leftCount, setLeftCount] = useState(0)
  const [showLeftNotice, setShowLeftNotice] = useState(false)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setLeftCount((n) => n + 1)
        studentApi.reportEvent(attemptId, 'left_window').catch(() => {})
      } else {
        setShowLeftNotice(true)
        studentApi.reportEvent(attemptId, 'returned').catch(() => {})
      }
    }
    const beforeUnload = (e: BeforeUnloadEvent) => { if (!finished.current) e.preventDefault() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [attemptId])

  const answered = useMemo(() => questions.filter((q) => answers[q.id]).length, [questions, answers])

  return {
    questions, index, setIndex, answers, select, flagged, toggleFlag, answered,
    unanswered: questions.length - answered,
    saveState, remaining, warning: warningLevel(remaining),
    submit, submitting, submitError, leftCount, showLeftNotice, dismissLeftNotice: () => setShowLeftNotice(false),
  }
}
