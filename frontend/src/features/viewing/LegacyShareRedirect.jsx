import { Navigate, useParams } from 'react-router-dom'
import { useViewing } from './useViewingSession'

/** Old /doctor/shares/:id links: into the viewer if that record is open, otherwise to the scanner. */
export default function LegacyShareRedirect() {
  const { shareId } = useParams()
  const { session } = useViewing()
  return session?.shareId === shareId ? (
    <Navigate to={`/doctor/view/${session.id}`} replace />
  ) : (
    <Navigate to="/doctor" replace />
  )
}
