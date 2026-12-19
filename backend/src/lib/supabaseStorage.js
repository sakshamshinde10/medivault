import { Readable } from 'node:stream'

/**
 * Private-bucket file storage on Supabase. Uses the REST API directly (no SDK). The service-role
 * key stays on the server; files are only ever served through our own authenticated routes.
 */
export function createSupabaseStorage({
  url,
  serviceKey,
  bucket = 'documents',
  fetchImpl = fetch,
}) {
  const base = `${url.replace(/\/+$/, '')}/storage/v1`
  const headers = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey }
  // Keys are server-generated (usr_x/abc.pdf); encode each segment anyway.
  const objectUrl = (key) =>
    `${base}/object/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`

  // Network blips (flaky DNS, a 5xx) are retried; every call here is safe to repeat.
  async function send(path, init, attempts = 3) {
    for (let i = 1; ; i++) {
      try {
        const res = await fetchImpl(path, { ...init, headers: { ...headers, ...init?.headers } })
        if (res.status < 500 || i >= attempts) return res
      } catch (err) {
        if (i >= attempts) throw err
      }
      await new Promise((r) => setTimeout(r, 300 * i))
    }
  }

  async function call(path, init, okStatuses = [200]) {
    const res = await send(path, init)
    if (!okStatuses.includes(res.status)) {
      const detail = await res.text().catch(() => '')
      throw new Error(`Supabase storage ${res.status}: ${detail.slice(0, 200)}`)
    }
    return res
  }

  return {
    /** Creates the private bucket if it does not exist. Safe to call on every start. */
    async ensureBucket(maxBytes) {
      const res = await send(`${base}/bucket/${bucket}`, {})
      if (res.status === 200) return
      await call(
        `${base}/bucket`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: bucket,
            name: bucket,
            public: false,
            file_size_limit: maxBytes,
          }),
        },
        [200, 201],
      )
    },
    async put(key, buffer, contentType = 'application/octet-stream') {
      await call(
        objectUrl(key),
        {
          method: 'POST',
          headers: {
            'Content-Type': contentType,
            'x-upsert': 'true',
            // Medical files must not linger in a CDN cache after they are deleted.
            'cache-control': 'max-age=0, no-store',
          },
          body: buffer,
        },
        [200, 201],
      )
    },
    async stream(key) {
      const res = await call(objectUrl(key), { method: 'GET' })
      return Readable.fromWeb(res.body)
    },
    async read(key) {
      const res = await call(objectUrl(key), { method: 'GET' })
      return Buffer.from(await res.arrayBuffer())
    },
    async remove(key) {
      const res = await send(objectUrl(key), { method: 'DELETE' })
      if (![200, 204, 400, 404].includes(res.status))
        throw new Error(`Supabase delete ${res.status}`)
    },
  }
}
