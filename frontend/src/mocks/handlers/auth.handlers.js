import { addUser, findUserByEmail, findUserById, toPublicUser } from '@/mocks/fixtures/users'
import { ApiError } from './ApiError'
import { register } from './router'

const tokenFor = (user) => `mock-token.${user.id}`
const userIdFromToken = (token) => token?.replace('mock-token.', '')

register('POST', '/auth/login', ({ body }) => {
  const user = findUserByEmail(body.email ?? '')
  if (!user || user.password !== body.password) {
    throw new ApiError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS')
  }
  return { user: toPublicUser(user), token: tokenFor(user) }
})

register('POST', '/auth/register', ({ body }) => {
  if (findUserByEmail(body.email)) {
    throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_TAKEN')
  }
  const user = addUser({
    name: body.name.trim(),
    email: body.email.trim().toLowerCase(),
    password: body.password,
    role: body.role,
    ...(body.role === 'doctor' ? { registrationNumber: body.registrationNumber?.trim() } : {}),
  })
  return { user: toPublicUser(user), token: tokenFor(user) }
})

register(
  'GET',
  '/auth/me',
  ({ auth }) => {
    const user = findUserById(userIdFromToken(auth.token))
    if (!user) throw new ApiError(401, 'Your session has expired.', 'UNAUTHENTICATED')
    return { user: toPublicUser(user) }
  },
  { reliable: true },
)

register('POST', '/auth/logout', () => ({ ok: true }), { latency: 0, reliable: true })
