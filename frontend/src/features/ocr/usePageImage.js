import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { apiUrl } from '@/app/store/baseQuery'

/** A page image of the signed-in patient's own document, as a temporary object URL. */
export function usePageImage(documentId, page) {
  const token = useSelector((state) => state.auth.token)
  const key = `${documentId}/${page}`
  const [image, setImage] = useState({ key: null, url: null, failed: false })

  useEffect(() => {
    const controller = new AbortController()
    let url = null
    fetch(`${apiUrl}/documents/${documentId}/pages/${page}`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('page')
        url = URL.createObjectURL(await res.blob())
        if (controller.signal.aborted) URL.revokeObjectURL(url)
        else setImage({ key: `${documentId}/${page}`, url, failed: false })
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setImage({ key: `${documentId}/${page}`, url: null, failed: true })
        }
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [documentId, page, token])

  return image.key === key ? image : { url: null, failed: false }
}
