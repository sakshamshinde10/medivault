import { apiUrl, authTimeout } from '@/app/store/baseQuery'

export async function recoveryRequest(path, body, signal) {
  const timeout = AbortSignal.timeout(authTimeout)
  const response = await fetch(`${apiUrl}/auth/${path}`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw Object.assign(new Error('Password recovery request failed'), { code: data?.code, details: data?.details })
  }
}
