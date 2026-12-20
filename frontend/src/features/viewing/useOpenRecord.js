import { useCallback } from 'react'
import { useDispatch, useStore } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { viewingStarted } from './viewingSlice'
import { useCloseSessionMutation, useOpenSessionMutation } from './viewingApi'

const KNOWN = ['INVALID_CODE', 'REVOKED', 'EXPIRED', 'NO_DOCUMENTS']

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

  const open = useCallback(
    async (code, method) => {
      const earlier = store.getState().viewing.session
      const { token, session } = await openSession({ code, method }).unwrap()
      // Opening another record while one is open ends the first properly.
      if (earlier) await closeSession(earlier.id)
      dispatch(viewingStarted({ token, session }))
      navigate(`/doctor/view/${session.id}`, { replace: true })
    },
    [closeSession, dispatch, navigate, openSession, store],
  )

  return { open, isLoading }
}
