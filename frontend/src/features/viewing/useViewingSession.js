import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import {
  useCloseSessionMutation,
  useGetSessionStatusQuery,
  useSessionActivityMutation,
} from './viewingApi'
import { selectViewing, sessionRefreshed, viewingEnded } from './viewingSlice'

const STATUS_POLL_MS = 30_000
const PING_EVERY_MS = 60_000
export const WARN_SECONDS = 120

/** The viewing session the doctor currently holds, or null. */
export const useViewing = () => useSelector(selectViewing)

/** Closes the session on the server, then wipes every trace of it here and returns to the scanner. */
export function useCloseSession() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { session } = useViewing()
  const [close, { isLoading }] = useCloseSessionMutation()

  const closeNow = useCallback(async () => {
    if (!session) return
    // Even if the request fails the credential is dropped here; the server also expires it.
    await close(session.id)
    dispatch(viewingEnded('CLOSED'))
    navigate('/doctor', { replace: true })
  }, [close, dispatch, navigate, session])

  return { closeNow, isClosing: isLoading }
}

/**
 * Keeps the viewing session honest on the client: a ticking countdown against the server's clock,
 * activity pings that keep an in-use session alive, and a poll that notices a revocation.
 * The server enforces all of it regardless; this only tells the doctor what is happening.
 */
export function useSessionClock() {
  const dispatch = useDispatch()
  const { session } = useViewing()
  const [ping] = useSessionActivityMutation()
  const [now, setNow] = useState(() => Date.now())
  const touched = useRef(false)
  const id = session?.id

  // The server's clock is authoritative; remember how far this device's clock is from it.
  const [skew, setSkew] = useState(0)
  const serverTime = session?.serverTime
  useEffect(() => {
    if (serverTime) queueMicrotask(() => setSkew(Date.parse(serverTime) - Date.now()))
  }, [serverTime])
  const serverNow = now + skew

  useEffect(() => {
    if (!id) return undefined
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [id])

  // Real use (pointer, keys, scroll) counts as activity; idle tabs do not.
  useEffect(() => {
    if (!id) return undefined
    const mark = () => {
      touched.current = true
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, mark, { passive: true, capture: true }))
    const timer = setInterval(async () => {
      if (!touched.current) return
      touched.current = false
      const result = await ping(id)
      if (result.data) dispatch(sessionRefreshed(result.data))
    }, PING_EVERY_MS)
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark, { capture: true }))
      clearInterval(timer)
    }
  }, [dispatch, id, ping])

  // A revoked or expired session answers 410 here; the API layer then ends it on this device too.
  const status = useGetSessionStatusQuery(id, { skip: !id, pollingInterval: STATUS_POLL_MS })
  useEffect(() => {
    if (status.data && status.data.id === id) dispatch(sessionRefreshed(status.data))
  }, [dispatch, id, status.data])

  const idleAt = session ? Date.parse(session.idleExpiresAt) : 0
  const maxAt = session ? Date.parse(session.expiresAt) : 0
  const endsAt = Math.min(idleAt, maxAt)
  const remaining = session ? Math.max(0, Math.round((endsAt - serverNow) / 1000)) : 0
  const limitedByTotal = session ? maxAt <= idleAt : false

  // Past the deadline: the next request would be refused anyway, so end it here immediately.
  useEffect(() => {
    if (session && remaining === 0 && serverNow >= endsAt) {
      dispatch(viewingEnded(limitedByTotal ? 'SESSION_EXPIRED' : 'SESSION_IDLE'))
    }
  }, [dispatch, endsAt, limitedByTotal, remaining, serverNow, session])

  const stayActive = useCallback(async () => {
    if (!id) return
    touched.current = false
    const result = await ping(id)
    if (result.data) dispatch(sessionRefreshed(result.data))
  }, [dispatch, id, ping])

  return {
    session,
    remaining,
    endsAt,
    warning: Boolean(session) && remaining > 0 && remaining <= WARN_SECONDS,
    limitedByTotal,
    stayActive,
  }
}

export const formatClock = (seconds) => {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
