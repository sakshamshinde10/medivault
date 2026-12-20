import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { baseApi } from '@/app/store/baseApi'
import { apiUrl } from '@/app/store/baseQuery'
import { signedIn, signedOut } from './authSlice'
import { homeForRole } from './paths'

/** Starting and ending a session, shared by the forms and the account menu. */
export function useSession() {
  const dispatch = useDispatch()
  const navigate = useNavigate()

  const start = ({ user, token, stayLoggedIn }, redirectTo) => {
    dispatch(baseApi.util.resetApiState())
    dispatch(signedIn({ user, token, stayLoggedIn }))
    navigate(redirectTo ?? homeForRole(user.role), { replace: true })
  }

  const end = () => {
    // Tell the server to revoke the refresh token. A plain fetch with keepalive, because the
    // store reset below would abort an RTK Query request; signing out never waits on it.
    fetch(`${apiUrl}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    }).catch(() => {})
    dispatch(signedOut())
    // Drop every cached response so the next user never sees the previous user's data.
    dispatch(baseApi.util.resetApiState())
    navigate('/', { replace: true })
  }

  return { start, end }
}
