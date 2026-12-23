import { readFileSync } from 'node:fs'
import Fuse from 'fuse.js'
import { normalise } from './reconcile.js'

/*
 * Medicine-name lookup over a dataset the operator supplies and is licensed to use
 * (MEDICINE_DICTIONARY_PATH). MedPass bundles no drug formulary, so without one this reports
 * "unavailable". Matches are suggestions: the transcription is never replaced, and no dose or
 * instruction is ever taken from the dataset.
 *
 * File: { "source": "...", "version": "...", "medicines": [
 *   { "generic": "...", "brands": ["..."], "strengths": ["500 mg"], "forms": ["tablet"] } ] }
 */
export function createDictionary({ path, data } = {}) {
  let loaded = data ?? null
  if (!loaded && path) {
    try {
      loaded = JSON.parse(readFileSync(path, 'utf8'))
    } catch {
      loaded = null
    }
  }
  const entries = (loaded?.medicines ?? []).flatMap((m) =>
    [m.generic, ...(m.brands ?? [])].filter(Boolean).map((name, i) => ({
      name,
      generic: m.generic,
      kind: i === 0 ? 'generic' : 'brand',
      strengths: m.strengths ?? [],
      forms: m.forms ?? [],
    })),
  )
  if (!entries.length) {
    return { available: false, source: null, lookup: () => null }
  }
  const fuse = new Fuse(entries, { keys: ['name'], threshold: 0.35, includeScore: true })
  const exact = new Map(entries.map((e) => [normalise(e.name), e]))

  return {
    available: true,
    source: [loaded.source, loaded.version].filter(Boolean).join(' '),
    lookup(name, strength) {
      const text = normalise(name).replace(/^(tab|cap|syp|syr|inj)\.?\s+/, '')
      if (!text) return null
      const hit = exact.get(text)
      const found = hit ? [hit] : fuse.search(text, { limit: 3 }).map((r) => r.item)
      return {
        match: hit ? 'exact' : found.length ? 'similar' : 'none',
        candidates: found.map((e) => ({
          name: e.name,
          generic: e.generic,
          kind: e.kind,
          forms: e.forms,
          strengthListed: strength
            ? e.strengths.some((s) => normalise(s) === normalise(strength))
            : null,
        })),
      }
    },
  }
}
