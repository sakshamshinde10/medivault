import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { apiUrl } from '@/app/store/baseQuery'

/**
 * The patient's original upload, streamed through the authenticated endpoint: there is no public
 * or shareable URL for it. The bytes live in memory as an object URL that is revoked on unmount
 * (and the whole component goes away when the session closes). The mock API has no files.
 */
export function ProtectedFile({ documentId, mimeType, title }) {
  const { t } = useTranslation('clinic')
  const authToken = useSelector((s) => s.auth.token)
  const viewing = useSelector((s) => s.viewing)
  const sessionId = viewing.session?.id
  const viewingToken = viewing.token
  const [state, setState] = useState({ url: null, failed: false })

  useEffect(() => {
    if (!sessionId || !viewingToken) return undefined
    const controller = new AbortController()
    let objectUrl = null
    fetch(`${apiUrl}/doctor/sessions/${sessionId}/documents/${documentId}/file`, {
      headers: { Authorization: `Bearer ${authToken}`, 'X-Viewing-Session': viewingToken },
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('unavailable'))))
      .then((blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setState({ url: objectUrl, failed: false })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ url: null, failed: true })
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setState({ url: null, failed: false })
    }
  }, [authToken, documentId, sessionId, viewingToken])

  if (!mimeType) return null
  if (state.failed) return <p className="text-small text-muted">{t('viewer.fileUnavailable')}</p>
  if (!state.url) return null

  return (
    <figure className="mt-4">
      <figcaption className="text-eyebrow text-muted">{t('viewer.original')}</figcaption>
      {mimeType.startsWith('image/') ? (
        <img
          src={state.url}
          alt={title}
          draggable={false}
          className="mt-2 max-h-[32rem] w-full rounded-md border border-line object-contain"
        />
      ) : (
        <iframe
          src={`${state.url}#toolbar=0&navpanes=0`}
          title={title}
          sandbox=""
          className="mt-2 h-[32rem] w-full rounded-md border border-line"
        />
      )}
    </figure>
  )
}
