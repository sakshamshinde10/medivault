import { useCallback } from 'react'
import { useDispatch, useStore } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { viewingStarted } from './viewingSlice'
import { useCloseSessionMutation, useOpenSessionMutation } from './viewingApi'

const KNOWN = ['INVALID_CODE', 'REVOKED', 'EXPIRED', 'NO_DOCUMENTS', 'CODE_USED']

/** Which message to show for a failed open; unknown failures get the generic one. */
export const openErrorKey = (error) => {
  const code = error?.data?.code
  if (KNOWN.includes(code)) return code
  return error?.status === 429 ? 'TOO_MANY' : 'GENERIC'
}

/**
 * Opens a record the way every entry point does (typed code, scanned QR, patient's link): the
 * server verifies the permission and issues a viewing session, and only then do we navigate.
 */
export function useOpenRecord() {
  const dispatch = useDispatch()
  const store = useStore()
  const navigate = useNavigate()
  const [openSession, { isLoading }] = useOpenSessionMutation()
  const [closeSession] = useCloseSessionMutation()

  const accept = useCallback(
    async ({ token, session }) => {
      const skew = Date.parse(session.serverTime) - Date.now()
      const earlier = store.getState().viewing.session
      if (earlier) await closeSession(earlier.id)
      dispatch(viewingStarted({ token, session, skew }))
      navigate(`/doctor/view/${session.id}`, { replace: true })
    },
    [closeSession, dispatch, navigate, store],
  )

  const open = useCallback(
    async (code, method) => {
      await accept(await openSession({ code, method }).unwrap())
    },
    [accept, openSession],
  )

  return { open, accept, isLoading }
}
