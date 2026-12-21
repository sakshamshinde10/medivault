import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { apiUrl } from '@/app/store/baseQuery'

/** Opens the uploaded file in a new tab. The file needs the sign-in token, so it is fetched first. */
export function useOpenOriginal(documentId) {
  const token = useSelector((state) => state.auth.token)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef(null)
  useEffect(() => () => pending.current?.abort(), [documentId, token])

  const open = async () => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const tab = window.open('', '_blank') // opened now so the click is not treated as a popup
    setLoading(true)
    setFailed(false)
    try {
      const res = await fetch(`${apiUrl}/documents/${documentId}/file`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]),
      })
      if (!res.ok) throw new Error('file')
      const url = URL.createObjectURL(await res.blob())
      if (controller.signal.aborted) {
        URL.revokeObjectURL(url)
        tab?.close()
        return
      }
      if (tab) {
        tab.location.href = url
        tab.addEventListener('load', () => URL.revokeObjectURL(url), { once: true })
      }
      else window.location.assign(url)
    } catch {
      tab?.close()
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setLoading(false)
      }
    }
  }
  return { open, loading, failed }
}
