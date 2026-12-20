import { useEffect } from 'react'
import { useGetDocumentsQuery } from '../documentsApi'
import { useReadyNotifications } from '../useReadyNotifications'

/** Mounted once in the app shell: keeps checking while a document is being read, then says so. */
export function DocumentWatcher() {
  const { data, refetch } = useGetDocumentsQuery('all')
  const busy = Boolean(data?.some((d) => d.status === 'processing'))

  useEffect(() => {
    if (!busy) return undefined
    const timer = setInterval(refetch, 2000)
    return () => clearInterval(timer)
  }, [busy, refetch])

  useReadyNotifications(data)
  return null
}
