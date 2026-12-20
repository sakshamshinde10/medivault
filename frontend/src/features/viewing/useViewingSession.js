import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { baseQuery } from '@/app/store/baseQuery'
import { useGetSessionStatusQuery } from './viewingApi'
import { selectViewing, sessionRefreshed, viewingEnded } from './viewingSlice'

const STATUS_POLL_MS = 10_000
export const WARN_SECONDS = 120

/** The viewing session the doctor currently holds, or null. */
export const useViewing = () => useSelector(selectViewing)

/** Closes the session on the server, then wipes every trace of it here and returns to the scanner. */
export function useCloseSession() {
  const dispatch = useDispatch()
  const { session, token } = useViewing()
  return useCallback(() => {
    if (!session) return
    // resetApiState aborts managed requests. Use the same authenticated transport
    // outside the cache so clearing the viewer cannot abort the revocation.
    dispatch(async (send, getState) => {
      const api = { dispatch: send, getState, signal: new AbortController().signal }
      const args = {
        url: `/doctor/sessions/${session.id}/close`,
        method: 'POST',
        headers: { 'X-Viewing-Session': token },
        keepalive: true,
        timeout: 8000,
      }
      const result = await baseQuery(args, api)
      if (result.error && getState().viewing.endedReason === 'CLOSED') {
        send(viewingEnded('CLOSE_FAILED'))
      }
    })
    dispatch(viewingEnded('CLOSED'))
  }, [dispatch, session, token])
}

// On reload only the credential and session ID survive. Wait for server validation
// before mounting the viewer. Subsequent polls check revocation, never move the clock.
export function useSessionClock() {
  const dispatch = useDispatch()
  const { session, skew = 0 } = useViewing()
  const id = session?.id
  const status = useGetSessionStatusQuery(id, {
    skip: !id,
    pollingInterval: STATUS_POLL_MS,
    refetchOnMountOrArgChange: true,
  })
  useEffect(() => {
    const data = status.currentData
    if (data && !session?.expiresAt) {
      dispatch(sessionRefreshed({ session: data, skew: Date.parse(data.serverTime) - Date.now() }))
    }
  }, [dispatch, session?.expiresAt, status.currentData])

  const deadline = session?.expiresAt ? Date.parse(session.expiresAt) - skew : null
  const [tickState, setTickState] = useState(null)
  useEffect(() => {
    if (!deadline) return
    let timer
    const tick = () => {
      clearTimeout(timer)
      const time = Date.now()
      if (time >= deadline) {
        dispatch(viewingEnded('SESSION_EXPIRED'))
        return
      }
      setTickState({ id, time })
      timer = setTimeout(tick, (deadline - time) % 1000 || 1000)
    }
    timer = setTimeout(tick, 0)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [deadline, dispatch, id])
  const now =
    tickState && tickState.id === id ? tickState.time : Date.parse(session?.serverTime) - skew
  const remaining = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0
  return { remaining, warning: remaining <= WARN_SECONDS, error: status.isError }
}

export const formatClock = (seconds) => {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
