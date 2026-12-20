import { useState } from 'react'
import { useSelector } from 'react-redux'
import { apiUrl } from '@/app/store/baseQuery'

/** Opens the uploaded file in a new tab. The file needs the sign-in token, so it is fetched first. */
export function useOpenOriginal(documentId) {
  const token = useSelector((state) => state.auth.token)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const open = async () => {
    const tab = window.open('', '_blank') // opened now so the click is not treated as a popup
    setLoading(true)
    setFailed(false)
    try {
      const res = await fetch(`${apiUrl}/documents/${documentId}/file`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      })
      if (!res.ok) throw new Error('file')
      const url = URL.createObjectURL(await res.blob())
      if (tab) tab.location.href = url
      else window.location.assign(url)
    } catch {
      tab?.close()
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }
  return { open, loading, failed }
}
