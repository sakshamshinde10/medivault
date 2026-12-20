/*
 * Optional lookups against public, keyless reference services. They supplement the local catalogue;
 * they never replace it and never decide anything. Every call has a timeout and a cache, and any
 * failure returns null so the review simply says the information was unavailable.
 *
 *  - RxNorm (US National Library of Medicine): normalises a generic/ingredient name to an RxCUI.
 *    Covers generics well. Indian brand names are mostly NOT in it.
 *  - openFDA drug labels (US): the manufacturer label text for indications and drug interactions.
 *    US labels, free text, "not validated" by FDA's own disclaimer. Shown as an excerpt with its
 *    source; never used to call something safe.
 *
 * RxNav's interaction API was retired, so structured interaction data comes from the local table.
 */
const TTL_MS = 6 * 60 * 60 * 1000

export function createExternalLookup({
  enabled = false,
  fetchImpl = fetch,
  timeoutMs = 4000,
  now = () => Date.now(),
} = {}) {
  const cache = new Map()
  const remember = async (key, load) => {
    const hit = cache.get(key)
    if (hit && now() - hit.at < TTL_MS) return hit.value
    let value
    try {
      value = await load()
    } catch {
      return null // unavailable: not cached, so the next call can try again
    }
    cache.set(key, { at: now(), value })
    if (cache.size > 500) cache.delete(cache.keys().next().value)
    return value
  }
  const getJson = async (url) => {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) throw new Error(String(res.status))
    return res.json()
  }

  return {
    enabled,
    /** Ingredient name -> { rxcui, name } or null. */
    ingredient(name) {
      if (!enabled || !name) return Promise.resolve(null)
      const q = encodeURIComponent(name)
      return remember(`rx:${name.toLowerCase()}`, async () => {
        const json = await getJson(
          `https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${q}&maxEntries=1`,
        )
        const top = json?.approximateGroup?.candidate?.[0]
        if (!top || Number(top.score) < 8) return null
        return { rxcui: top.rxcui, name: top.name ?? name }
      })
    },
    /** US label excerpts for a generic name: indications and drug interactions text. */
    label(generic) {
      if (!enabled || !generic) return Promise.resolve(null)
      const q = encodeURIComponent(`"${generic.split(' ')[0].toLowerCase()}"`)
      return remember(`fda:${generic.toLowerCase()}`, async () => {
        const json = await getJson(
          `https://api.fda.gov/drug/label.json?search=openfda.generic_name:${q}&limit=1`,
        )
        const r = json?.results?.[0]
        if (!r) return null
        const clip = (v) =>
          (Array.isArray(v) ? v.join(' ') : '').replace(/\s+/g, ' ').slice(0, 1500)
        return {
          indications: clip(r.indications_and_usage),
          interactions: clip(r.drug_interactions),
          source: 'openFDA drug label (US, not validated by FDA)',
        }
      })
    },
  }
}
