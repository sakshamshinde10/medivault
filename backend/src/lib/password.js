import bcrypt from 'bcryptjs'

export const hashPassword = (plain, cost) => bcrypt.hash(plain, cost)

// A real hash to compare against when the email is unknown, so "no such user" and "wrong
// password" take about the same time and can't be told apart by timing.
const dummyByCost = new Map()
export async function verifyPassword(plain, hash, cost) {
  if (hash) return bcrypt.compare(plain, hash)
  if (!dummyByCost.has(cost)) dummyByCost.set(cost, bcrypt.hash('not-a-real-password', cost))
  await bcrypt.compare(plain, await dummyByCost.get(cost))
  return false
}
