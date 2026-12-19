import { DEFAULT_LATENCY_MS, shouldSimulateErrors, sleep } from '@/mocks/config'

/**
 * RTK Query base query backed by the in-browser mock API.
 * Accepts the same arguments as fetchBaseQuery: a URL string or { url, method, params, body }.
 */
export const mockBaseQuery = async (args, api) => {
  const request = typeof args === 'string' ? { url: args } : args
  const method = (request.method ?? 'GET').toUpperCase()
  const [pathname] = request.url.split('?')

  try {
    // The mock API loads on first request, so it stays out of the initial bundle.
    const [{ resolve }] = await Promise.all([
      import('@/mocks/handlers/router'),
      import('@/mocks/handlers'),
    ])
    const { route, params } = resolve(method, pathname)
    await sleep(route.options.latency ?? DEFAULT_LATENCY_MS)

    if (shouldSimulateErrors() && !route.options.reliable && Math.random() < 0.12) {
      throw Object.assign(new Error('The service is temporarily unavailable.'), {
        status: 503,
        code: 'SIMULATED',
      })
    }

    const data = await route.handler({
      params,
      query: request.params ?? {},
      body: request.body,
      auth: api.getState().auth,
    })
    // A real network response is a copy; RTK Query freezes what it stores, which must never
    // freeze the mock database itself.
    return { data: structuredClone(data) }
  } catch (error) {
    return {
      error: {
        status: error.status ?? 500,
        data: { message: error.message || 'Something went wrong.', code: error.code },
      },
    }
  }
}
