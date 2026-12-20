import { useEffect, useRef } from 'react'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'

/** Tells the patient when a document they were waiting for has been read. */
export function useReadyNotifications(documents) {
  const dispatch = useDispatch()
  const { t } = useTranslation('documents')
  const previous = useRef(null)

  useEffect(() => {
    if (!documents) return
    const now = new Map(documents.map((d) => [d.id, d.status]))
    if (previous.current) {
      for (const doc of documents) {
        const before = previous.current.get(doc.id)
        if (before === 'processing' && doc.status !== 'processing') {
          dispatch(
            toastAdded(
              doc.status === 'failed'
                ? { tone: 'error', title: t('notify.failed', { name: doc.title }) }
                : { tone: 'success', title: t('notify.ready', { name: doc.title }) },
            ),
          )
        }
      }
    }
    previous.current = now
  }, [documents, dispatch, t])
}
