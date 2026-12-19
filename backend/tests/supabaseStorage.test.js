import { describe, expect, it } from 'vitest'
import { createSupabaseStorage } from '../src/lib/supabaseStorage.js'

const recorder = (responses) => {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, ...init })
    const next = responses.shift() ?? { status: 200 }
    return new Response(next.body ?? '', { status: next.status })
  }
  return { calls, fetchImpl }
}
const make = (responses) => {
  const r = recorder(responses)
  return {
    ...r,
    store: createSupabaseStorage({
      url: 'https://x.supabase.co/',
      serviceKey: 'KEY',
      fetchImpl: r.fetchImpl,
    }),
  }
}

describe('supabase storage adapter', () => {
  it('uploads to a private bucket with the service key and the real content type', async () => {
    const { store, calls } = make([{ status: 200 }])
    await store.put('usr_a/b c.pdf', Buffer.from('x'), 'application/pdf')
    expect(calls[0].url).toBe('https://x.supabase.co/storage/v1/object/documents/usr_a/b%20c.pdf')
    expect(calls[0].headers).toMatchObject({
      Authorization: 'Bearer KEY',
      'Content-Type': 'application/pdf',
    })
  })

  it('reads back bytes and streams', async () => {
    const { store } = make([
      { status: 200, body: 'hello' },
      { status: 200, body: 'hello' },
    ])
    expect((await store.read('k/a.pdf')).toString()).toBe('hello')
    let text = ''
    for await (const chunk of await store.stream('k/a.pdf')) text += chunk
    expect(text).toBe('hello')
  })

  it('throws on a failed upload without leaking the key', async () => {
    const first = make([{ status: 403, body: 'denied' }]).store
    await expect(first.put('k/a.pdf', Buffer.from('x'))).rejects.toThrow(/403/)
    const second = make([{ status: 403, body: 'denied' }]).store
    await expect(second.put('k/a.pdf', Buffer.from('x'))).rejects.toThrow(/^(?!.*KEY)/)
  })

  it('treats deleting a missing file as success', async () => {
    const { store } = make([{ status: 404 }])
    await expect(store.remove('k/a.pdf')).resolves.toBeUndefined()
  })

  it('creates the bucket only when it is missing, as private', async () => {
    const { store, calls } = make([{ status: 404 }, { status: 200 }])
    await store.ensureBucket(1000)
    expect(JSON.parse(calls[1].body)).toMatchObject({ id: 'documents', public: false })
    const again = make([{ status: 200 }])
    await again.store.ensureBucket(1000)
    expect(again.calls).toHaveLength(1)
  })
})

describe('retries', () => {
  it('retries a network error and a 503, then succeeds', async () => {
    let n = 0
    const fetchImpl = async () => {
      n += 1
      if (n === 1) throw new Error('getaddrinfo ENOTFOUND')
      if (n === 2) return new Response('', { status: 503 })
      return new Response('', { status: 200 })
    }
    const store = createSupabaseStorage({
      url: 'https://x.supabase.co',
      serviceKey: 'K',
      fetchImpl,
    })
    await store.put('a/b.pdf', Buffer.from('x'), 'application/pdf')
    expect(n).toBe(3)
  })
})
