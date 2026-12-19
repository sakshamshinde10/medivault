import { STORAGE_KEYS } from '@/lib/constants'

/** Fixed latency keeps the demo predictable. Handlers can pass their own delay. */
export const DEFAULT_LATENCY_MS = 350

/**
 * Failure simulation is OFF by default so the core demo is always repeatable.
 * Enable it from the console to exercise error states:
 *   localStorage.setItem('mv:simulate-errors', '1')
 */
export const shouldSimulateErrors = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.simulateErrors) === '1'
  } catch {
    return false
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
