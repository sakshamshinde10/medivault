import { ApiError } from './ApiError'

/**
 * Tiny route table for the mock API. Handlers look like real HTTP endpoints:
 *   register('GET', '/documents/:id', ({ params, query, body, auth }) => ...)
 * so swapping in the Express backend never changes an endpoint definition.
 */
const routes = []

const compile = (path) => {
  const keys = []
  const pattern = path.replace(/:[^/]+/g, (m) => {
    keys.push(m.slice(1))
    return '([^/]+)'
  })
  return { regex: new RegExp(`^${pattern}$`), keys }
}

export function register(method, path, handler, options = {}) {
  routes.push({ method, ...compile(path), handler, options })
}

export function resolve(method, pathname) {
  for (const route of routes) {
    if (route.method !== method) continue
    const match = route.regex.exec(pathname)
    if (!match) continue
    const params = Object.fromEntries(
      route.keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]),
    )
    return { route, params }
  }
  throw new ApiError(404, `No mock handler for ${method} ${pathname}`, 'NOT_FOUND')
}
