import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { baseApi } from '@/app/store/baseApi'
import { signedIn, signedOut } from './authSlice'
import { homeForRole } from './paths'

/** Starting and ending a session, shared by the forms and the account menu. */
export function useSession() {
  const dispatch = useDispatch()
  const navigate = useNavigate()

  const start = ({ user, token }, redirectTo) => {
    dispatch(signedIn({ user, token }))
    navigate(redirectTo ?? homeForRole(user.role), { replace: true })
  }

  const end = () => {
    dispatch(signedOut())
    // Drop every cached response so the next user never sees the previous user's data.
    dispatch(baseApi.util.resetApiState())
    navigate('/', { replace: true })
  }

  return { start, end }
}
