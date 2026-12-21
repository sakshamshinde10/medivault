import { decryptString, encryptString } from '../../lib/crypto/envelope.js'

/**
 * Vector stores share one interface. Every call is scoped to a patient: there is no way to search
 * or list across patients.
 *   replace(patientId, documentId, hash, rows[{id, content, embedding}])
 *   search(patientId, embedding, k) -> [{id, documentId, content, similarity}]
 *   listIndexed(patientId) -> Map(documentId -> hash)
 *   deleteMissing(patientId, keepDocumentIds)
 *   ping() -> boolean
 */

/** In-memory store: tests, and local runs without Supabase. Data is lost on restart. */
export function createMemoryVectorStore() {
  const rows = []
  const cosine = (a, b) => {
    let dot = 0
    let na = 0
    let nb = 0
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i]
      na += a[i] * a[i]
      nb += b[i] * b[i]
    }
    return na && nb ? dot / Math.sqrt(na * nb) : 0
  }
  return {
    name: 'memory',
    async replace(patientId, documentId, hash, items) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].patientId === patientId && rows[i].documentId === documentId) rows.splice(i, 1)
      }
      for (const r of items) rows.push({ ...r, patientId, documentId, hash })
    },
    async search(patientId, embedding, k) {
      return rows
        .filter((r) => r.patientId === patientId)
        .map((r) => ({
          id: r.id,
          documentId: r.documentId,
          content: r.content,
          similarity: cosine(embedding, r.embedding),
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, k)
    },
    async listIndexed(patientId) {
      return new Map(
        rows.filter((r) => r.patientId === patientId).map((r) => [r.documentId, r.hash]),
      )
    },
    async deleteMissing(patientId, keep) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].patientId === patientId && !keep.includes(rows[i].documentId)) rows.splice(i, 1)
      }
    },
    async ping() {
      return true
    },
  }
}

/** Supabase Postgres + pgvector through its REST API. Needs sql/vector_setup.sql applied once. */
export function createSupabaseVectorStore({ url, serviceKey, fetchImpl = fetch }) {
  const base = `${url.replace(/\/$/, '')}/rest/v1`
  const headers = {
    apikey: serviceKey,
    authorization: `Bearer ${serviceKey}`,
    'content-type': 'application/json',
  }

  async function call(path, init = {}, attempts = 3) {
    for (let i = 1; ; i++) {
      try {
        const res = await fetchImpl(`${base}${path}`, {
          ...init,
          headers: { ...headers, ...init.headers },
          signal: AbortSignal.timeout(8_000),
        })
        if (res.status < 500 || i >= attempts) {
          if (!res.ok)
            throw new Error(
              `vector store ${init.method ?? 'GET'} ${path.split('?')[0]} -> ${res.status}`,
            )
          return res
        }
        await res.body?.cancel()
      } catch (err) {
        if (i >= attempts || err.message.startsWith('vector store')) throw err
      }
      await new Promise((r) => setTimeout(r, 300 * i))
    }
  }
  const eq = (v) => `eq.${encodeURIComponent(v)}`

  return {
    name: 'supabase',
    async replace(patientId, documentId, hash, items) {
      await call(`/document_chunks?patient_id=${eq(patientId)}&document_id=${eq(documentId)}`, {
        method: 'DELETE',
      })
      if (items.length === 0) return
      await call('/document_chunks', {
        method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify(
          items.map((r) => ({
            id: r.id,
            patient_id: patientId,
            document_id: documentId,
            doc_hash: hash,
            // Encrypt chunk text with AES-256-GCM before persisting to Supabase pgvector.
            content: encryptString(r.content),
            embedding: `[${r.embedding.join(',')}]`,
          })),
        ),
      })
    },
    async search(patientId, embedding, k) {
      const res = await call('/rpc/match_chunks', {
        method: 'POST',
        body: JSON.stringify({
          query_embedding: `[${embedding.join(',')}]`,
          match_patient: patientId,
          match_count: k,
        }),
      })
      return (await res.json()).map((r) => ({
        id: r.id,
        documentId: r.document_id,
        content: decryptString(r.content),
        similarity: r.similarity,
      }))
    },
    async listIndexed(patientId) {
      const res = await call(
        `/document_chunks?patient_id=${eq(patientId)}&select=document_id,doc_hash`,
      )
      return new Map((await res.json()).map((r) => [r.document_id, r.doc_hash]))
    },
    async deleteMissing(patientId, keep) {
      const list = keep.map((id) => encodeURIComponent(id)).join(',')
      const filter = keep.length ? `&document_id=not.in.(${list})` : ''
      await call(`/document_chunks?patient_id=${eq(patientId)}${filter}`, { method: 'DELETE' })
    },
    async ping() {
      try {
        await call('/document_chunks?select=id&limit=1', {}, 1)
        return true
      } catch {
        return false
      }
    },
  }
}
