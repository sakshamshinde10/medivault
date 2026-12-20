import { AsyncLocalStorage } from 'node:async_hooks'

/*
 * Carries the doctor's viewing session (or why there is none) through one request, so the single
 * permission gate in the share service can enforce it without every caller passing it along.
 */
const store = new AsyncLocalStorage()

export const runWithViewing = (viewing, fn) => store.run({ viewing }, fn)
/** { session, error } for this request, or null outside a doctor request. */
export const currentViewing = () => store.getStore()?.viewing ?? null
