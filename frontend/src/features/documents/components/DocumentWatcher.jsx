import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useGetDocumentsQuery } from '../documentsApi'
import { useReadyNotifications } from '../useReadyNotifications'
import { fileRemoved, selectUploadItems } from '../uploadQueueSlice'

/** Mounted once in the app shell: keeps checking while a document is being read, then says so. */
export function DocumentWatcher() {
  const dispatch = useDispatch()
  const pending = useSelector(selectUploadItems)
  const busy = pending.some((item) => item.documentId)
  const { data } = useGetDocumentsQuery({ limit: 20 }, {
    skip: !busy, pollingInterval: busy ? 1500 : 0,
  })

  useEffect(() => {
    for (const item of pending) {
      const doc = data?.find((entry) => entry.id === item.documentId)
      if (doc && doc.status !== 'processing') dispatch(fileRemoved(item.id))
    }
  }, [data, dispatch, pending])

  useReadyNotifications(data)
  return null
}
